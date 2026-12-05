import { Controller, Headers, HttpStatus, Post, Req, Res } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ApiError, paymentsNotConfigured, providerNotConfigured } from '../common/errors';
import { StripeService } from '../stripe-svc/stripe.service';
import { NumbersService } from '../numbers/numbers.service';
import { WalletService } from '../wallet/wallet.service';
import { createInvoice } from '../common/invoice';
import { verifyTelnyxSignature } from '../providers/telnyx.provider';
import { validateTwilioSignature } from '../providers/twilio.provider';

/**
 * Provider + payment webhooks (blueprint §9, §10, §13).
 *
 *  - Stripe:  raw-body signature verification; events idempotent via
 *             WebhookEvent(provider, eventId). 503 when Stripe is unset.
 *  - Telnyx:  Ed25519 signature verification (TELNYX_PUBLIC_KEY). Inbound
 *             SMS stored + deduplicated by provider message id; delivery
 *             events update outbound status; Call Control events upsert
 *             call records. 503 when the public key is unset (events cannot
 *             be trusted, so nothing is processed).
 *  - Twilio:  X-Twilio-Signature (HMAC-SHA1) verification over the exact
 *             public URL + sorted form params. /webhooks/twilio receives
 *             inbound SMS, /webhooks/twilio/status message status callbacks,
 *             /webhooks/twilio/voice call events. 503 when the auth token
 *             is unset.
 */
@Controller('webhooks')
export class WebhooksController {
  constructor(
    private prisma: PrismaService,
    private stripe: StripeService,
    private numbers: NumbersService,
    private wallet: WalletService,
  ) {}

  private async seen(provider: string, eventId: string, type: string): Promise<boolean> {
    const existing = await this.prisma.webhookEvent.findUnique({ where: { provider_eventId: { provider, eventId } } });
    if (existing) return true;
    await this.prisma.webhookEvent.create({ data: { provider, eventId, type } });
    return false;
  }

  private async findNumberOwner(phoneNumber: string) {
    return this.prisma.customerNumber.findFirst({ where: { phoneNumber, status: { in: ['ACTIVE', 'PROVISIONING', 'SUSPENDED'] } }, orderBy: { createdAt: 'desc' } });
  }

  // ---------------------------------------------------------------- Stripe
  @Post('stripe')
  async stripeWebhook(@Req() req: any, @Headers('stripe-signature') signature: string) {
    if (!this.stripe.webhookConfigured) throw paymentsNotConfigured();
    let event: any;
    try {
      event = this.stripe.constructEvent(req.rawBody, signature);
    } catch {
      throw new ApiError(HttpStatus.BAD_REQUEST, 'INVALID_SIGNATURE', 'Stripe webhook signature verification failed.');
    }
    if (await this.seen('STRIPE', event.id, event.type)) return { received: true, duplicate: true };

    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as any;
      const meta = session.metadata || {};
      if (meta.purpose === 'TOPUP' && meta.paymentId) {
        const payment = await this.prisma.payment.findUnique({ where: { id: meta.paymentId } });
        if (payment && payment.status === 'pending') {
          await this.prisma.payment.update({ where: { id: payment.id }, data: { status: 'paid', stripePaymentIntentId: session.payment_intent || undefined } });
          await this.wallet.credit({
            userId: payment.userId, amountCents: payment.amountCents, reason: 'TOPUP',
            referenceType: 'Payment', referenceId: payment.id, idempotencyKey: `stripe:topup:${payment.id}`,
          });
          await createInvoice(this.prisma, { userId: payment.userId, amountCents: payment.amountCents, paymentId: payment.id, description: 'Wallet top-up' });
        }
      } else if (meta.purpose === 'NUMBER_ORDER' && meta.orderId) {
        await this.numbers.completeCardOrder(meta.orderId, session.payment_intent || undefined);
      }
    }
    if (event.type === 'charge.refunded') {
      const charge = event.data.object as any;
      if (charge.payment_intent) {
        await this.prisma.payment.updateMany({ where: { stripePaymentIntentId: charge.payment_intent }, data: { status: 'refunded' } });
      }
    }
    if (event.type === 'payment_intent.payment_failed') {
      const pi = event.data.object as any;
      await this.prisma.payment.updateMany({ where: { stripePaymentIntentId: pi.id, status: 'pending' }, data: { status: 'failed' } });
    }
    return { received: true };
  }

  // ---------------------------------------------------------------- Telnyx
  @Post('telnyx')
  async telnyxWebhook(@Req() req: any, @Headers('telnyx-signature-ed25519') signature: string, @Headers('telnyx-timestamp') timestamp: string) {
    const publicKey = process.env.TELNYX_PUBLIC_KEY || '';
    if (!publicKey) throw providerNotConfigured('Telnyx');
    const raw: Buffer = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
    if (!verifyTelnyxSignature(publicKey, signature || '', timestamp || '', raw)) {
      throw new ApiError(HttpStatus.UNAUTHORIZED, 'INVALID_SIGNATURE', 'Telnyx webhook signature verification failed.');
    }
    const data = req.body?.data || {};
    const eventType: string = data.event_type || '';
    const payload = data.payload || {};
    const eventId: string = data.id || payload.id || '';
    if (eventId && (await this.seen('TELNYX', eventId, eventType))) return { received: true, duplicate: true };

    if (eventType === 'message.received') {
      const to = payload.to?.[0]?.phone_number || payload.to || '';
      const owner = await this.findNumberOwner(to);
      if (owner && payload.id) {
        const exists = await this.prisma.message.findUnique({ where: { providerMessageId: payload.id } });
        if (!exists) {
          const msg = await this.prisma.message.create({
            data: {
              userId: owner.userId, customerNumberId: owner.id, provider: 'TELNYX', providerMessageId: payload.id,
              direction: 'INBOUND', from: payload.from?.phone_number || payload.from || '', to,
              body: payload.text || '', status: 'RECEIVED',
            },
          });
          const cp = await this.prisma.countryPrice.findUnique({ where: { countryCode: owner.countryCode } });
          const rate = cp?.smsInboundCents ?? 0;
          if (rate > 0) {
            try {
              await this.wallet.debit({ userId: owner.userId, amountCents: rate, reason: 'SMS_CHARGE', referenceType: 'Message', referenceId: msg.id, idempotencyKey: `sms-in:${msg.id}` });
              await this.prisma.usageRecord.create({ data: { userId: owner.userId, kind: 'SMS_INBOUND', quantity: 1, amountCents: rate, relatedType: 'Message', relatedId: msg.id } });
            } catch { /* insufficient balance: message is still stored; charge skipped */ }
          }
        }
      }
    }
    if (eventType === 'message.finalized' || eventType === 'message.sent') {
      if (payload.id) {
        const status = eventType === 'message.finalized'
          ? (payload.to?.[0]?.status === 'delivered' ? 'DELIVERED' : payload.to?.[0]?.status === 'failed' ? 'FAILED' : 'SENT')
          : 'SENT';
        await this.prisma.message.updateMany({ where: { providerMessageId: payload.id }, data: { status: status as any } });
      }
    }
    if (eventType.startsWith('call.')) {
      const callId = payload.call_control_id || payload.call_session_id || '';
      if (callId) {
        const toNum = payload.to || '';
        const fromNum = payload.from || '';
        const owner = (await this.findNumberOwner(toNum)) || (await this.findNumberOwner(fromNum));
        if (owner) {
          const direction = owner.phoneNumber === toNum ? 'INBOUND' : 'OUTBOUND';
          const statusMap: Record<string, string> = {
            'call.initiated': 'initiated', 'call.ringing': 'ringing', 'call.answered': 'in-progress',
            'call.hangup': 'completed', 'call.machine.detection.ended': 'in-progress', 'call.recording.saved': 'completed',
          };
          const existing = await this.prisma.call.findUnique({ where: { providerCallId: callId } });
          const duration = payload.duration_secs ? Number(payload.duration_secs) : undefined;
          if (existing) {
            await this.prisma.call.update({
              where: { id: existing.id },
              data: { status: statusMap[eventType] || existing.status, durationSeconds: duration ?? existing.durationSeconds, endedAt: eventType === 'call.hangup' ? new Date() : existing.endedAt },
            });
          } else {
            await this.prisma.call.create({
              data: {
                userId: owner.userId, customerNumberId: owner.id, provider: 'TELNYX', providerCallId: callId,
                direction: direction as any, from: fromNum, to: toNum, status: statusMap[eventType] || 'initiated', startedAt: new Date(),
              },
            });
          }
        }
      }
    }
    return { received: true };
  }

  // ---------------------------------------------------------------- Twilio
  private twilioUrl(req: any, path: string): string {
    const pub = (process.env.PUBLIC_API_URL || '').replace(/\/$/, '');
    if (pub) return `${pub}/api${path}`;
    return `${req.protocol}://${req.get('host')}/api${path}`;
  }

  private verifyTwilio(req: any, path: string) {
    const token = process.env.TWILIO_AUTH_TOKEN || '';
    if (!token) throw providerNotConfigured('Twilio');
    const signature = req.headers['x-twilio-signature'] || '';
    const params: Record<string, string> = {};
    for (const [k, v] of Object.entries(req.body || {})) params[k] = String(v);
    if (!validateTwilioSignature(token, signature, this.twilioUrl(req, path), params)) {
      throw new ApiError(HttpStatus.UNAUTHORIZED, 'INVALID_SIGNATURE', 'Twilio webhook signature verification failed.');
    }
    return params;
  }

  @Post('twilio')
  async twilioSms(@Req() req: any, @Res() res: any) {
    const p = this.verifyTwilio(req, '/webhooks/twilio');
    const sid = p.MessageSid || '';
    if (sid && (await this.seen('TWILIO', sid, 'message.received'))) {
      return res.status(200).type('text/xml').send('<Response></Response>');
    }
    const owner = await this.findNumberOwner(p.To || '');
    if (owner && sid) {
      const exists = await this.prisma.message.findUnique({ where: { providerMessageId: sid } });
      if (!exists) {
        await this.prisma.message.create({
          data: {
            userId: owner.userId, customerNumberId: owner.id, provider: 'TWILIO', providerMessageId: sid,
            direction: 'INBOUND', from: p.From || '', to: p.To || '', body: p.Body || '', status: 'RECEIVED',
          },
        });
      }
    }
    return res.status(200).type('text/xml').send('<Response></Response>');
  }

  @Post('twilio/status')
  async twilioStatus(@Req() req: any) {
    const p = this.verifyTwilio(req, '/webhooks/twilio/status');
    const sid = p.MessageSid || '';
    const statusMap: Record<string, string> = { delivered: 'DELIVERED', sent: 'SENT', sending: 'SENT', queued: 'SENT', failed: 'FAILED', undelivered: 'FAILED' };
    const mapped = statusMap[(p.MessageStatus || '').toLowerCase()];
    if (sid && mapped) {
      await this.prisma.message.updateMany({ where: { providerMessageId: sid }, data: { status: mapped as any, errorCode: mapped === 'FAILED' ? (p.ErrorCode || 'DELIVERY_FAILED') : undefined } });
    }
    return { received: true };
  }

  @Post('twilio/voice')
  async twilioVoice(@Req() req: any, @Res() res: any) {
    const p = this.verifyTwilio(req, '/webhooks/twilio/voice');
    const callSid = p.CallSid || '';
    if (callSid) {
      const owner = (await this.findNumberOwner(p.To || '')) || (await this.findNumberOwner(p.From || ''));
      if (owner) {
        const direction = owner.phoneNumber === (p.To || '') ? 'INBOUND' : 'OUTBOUND';
        const existing = await this.prisma.call.findUnique({ where: { providerCallId: callSid } });
        const status = (p.CallStatus || 'initiated').toLowerCase();
        const duration = p.CallDuration ? Number(p.CallDuration) : undefined;
        if (existing) {
          await this.prisma.call.update({
            where: { id: existing.id },
            data: { status, durationSeconds: duration ?? existing.durationSeconds, endedAt: status === 'completed' ? new Date() : existing.endedAt },
          });
        } else {
          await this.prisma.call.create({
            data: {
              userId: owner.userId, customerNumberId: owner.id, provider: 'TWILIO', providerCallId: callSid,
              direction: direction as any, from: p.From || '', to: p.To || '', status, startedAt: new Date(),
              durationSeconds: duration ?? null, endedAt: status === 'completed' ? new Date() : null,
            },
          });
        }
      }
    }
    // Phase 1 records call events only — no call handling/recording logic
    // (recording stays disabled by default, per blueprint §9).
    return res.status(200).type('text/xml').send('<Response></Response>');
  }
}
