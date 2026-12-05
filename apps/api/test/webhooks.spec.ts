import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import * as crypto from 'crypto';
import Stripe from 'stripe';
import { PrismaService } from '../src/prisma/prisma.service';
import { WalletService } from '../src/wallet/wallet.service';
import { createApp, makeUser } from './helpers';

describe('webhooks: stripe + telnyx + twilio', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => { ({ app, prisma } = await createApp()); });
  afterAll(async () => {
    delete process.env.TELNYX_PUBLIC_KEY;
    delete process.env.TWILIO_AUTH_TOKEN;
    delete process.env.PUBLIC_API_URL;
    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_WEBHOOK_SECRET;
    await app.close();
  });

  async function ownedNumber(userId: string, provider: 'TELNYX' | 'TWILIO', phoneNumber: string) {
    return prisma.customerNumber.create({
      data: { userId, provider, phoneNumber, countryCode: 'US', type: 'local', smsEnabled: true, voiceEnabled: true, status: 'ACTIVE', monthlyPriceCents: 500 },
    });
  }

  it('stripe webhook → 503 PAYMENTS_NOT_CONFIGURED when Stripe is unset', async () => {
    const res = await http().post('/api/webhooks/stripe').send({ id: 'evt_x' }).expect(503);
    expect(res.body.code).toBe('PAYMENTS_NOT_CONFIGURED');
  });

  it('telnyx webhook → 503 PROVIDER_NOT_CONFIGURED when no public key is set', async () => {
    const res = await http().post('/api/webhooks/telnyx').send({ data: { id: 'e1', event_type: 'message.received', payload: {} } }).expect(503);
    expect(res.body.code).toBe('PROVIDER_NOT_CONFIGURED');
  });

  describe('telnyx (Ed25519)', () => {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
    const rawPub = publicKey.export({ format: 'der', type: 'spki' }).subarray(-32);

    function sign(body: string) {
      const ts = String(Math.floor(Date.now() / 1000));
      const sig = crypto.sign(null, Buffer.from(`${ts}|${body}`), privateKey).toString('base64');
      return { 'telnyx-signature-ed25519': sig, 'telnyx-timestamp': ts };
    }

    beforeAll(() => { process.env.TELNYX_PUBLIC_KEY = Buffer.from(rawPub).toString('base64'); });

    it('rejects an invalid signature', async () => {
      const body = JSON.stringify({ data: { id: 'evt_bad', event_type: 'message.received', payload: {} } });
      await http().post('/api/webhooks/telnyx').set('Content-Type', 'application/json')
        .set('telnyx-signature-ed25519', 'AAAA').set('telnyx-timestamp', String(Math.floor(Date.now() / 1000)))
        .send(body).expect(401);
    });

    it('stores an inbound SMS once, deduplicates the replayed event', async () => {
      const u = await makeUser(app, prisma);
      await ownedNumber(u.user.id, 'TELNYX', '+15550001111');
      const body = JSON.stringify({
        data: {
          id: 'evt_telnyx_1', event_type: 'message.received',
          payload: { id: 'telnyx_msg_1', from: { phone_number: '+15559990000' }, to: [{ phone_number: '+15550001111' }], text: 'hi there' },
        },
      });
      const headers = sign(body);
      await http().post('/api/webhooks/telnyx').set('Content-Type', 'application/json').set(headers).send(body).expect(201);
      const msgs = await prisma.message.findMany({ where: { userId: u.user.id } });
      expect(msgs).toHaveLength(1);
      expect(msgs[0].direction).toBe('INBOUND');
      expect(msgs[0].body).toBe('hi there');
      expect(msgs[0].status).toBe('RECEIVED');

      const replay = await http().post('/api/webhooks/telnyx').set('Content-Type', 'application/json').set(headers).send(body).expect(201);
      expect(replay.body.duplicate).toBe(true);
      expect(await prisma.message.count({ where: { userId: u.user.id } })).toBe(1);
    });
  });

  describe('twilio (HMAC-SHA1)', () => {
    const token = 'test_auth_token_123';
    const pub = 'https://api.numoracloud.test';

    function twilioSig(path: string, params: Record<string, string>) {
      let data = `${pub}/api${path}`;
      for (const k of Object.keys(params).sort()) data += k + params[k];
      return crypto.createHmac('sha1', token).update(Buffer.from(data, 'utf-8')).digest('base64');
    }

    beforeAll(() => {
      process.env.TWILIO_AUTH_TOKEN = token;
      process.env.PUBLIC_API_URL = pub;
    });

    it('rejects an invalid signature', async () => {
      const params = { MessageSid: 'SM_bad', From: '+15559990000', To: '+15550002222', Body: 'x' };
      await http().post('/api/webhooks/twilio').type('form')
        .set('x-twilio-signature', 'bogus').send(params).expect(401);
    });

    it('stores an inbound SMS from a valid signed webhook', async () => {
      const u = await makeUser(app, prisma);
      await ownedNumber(u.user.id, 'TWILIO', '+15550002222');
      const params = { MessageSid: 'SM_twilio_1', From: '+15559990000', To: '+15550002222', Body: 'hello twilio' };
      await http().post('/api/webhooks/twilio').type('form')
        .set('x-twilio-signature', twilioSig('/webhooks/twilio', params)).send(params).expect(200);
      const msgs = await prisma.message.findMany({ where: { userId: u.user.id } });
      expect(msgs).toHaveLength(1);
      expect(msgs[0].provider).toBe('TWILIO');
      expect(msgs[0].body).toBe('hello twilio');
    });

    it('records a voice call event with duration', async () => {
      const u = await makeUser(app, prisma);
      await ownedNumber(u.user.id, 'TWILIO', '+15550002222');
      const params = { CallSid: 'CA_twilio_1', CallStatus: 'completed', From: '+15559990000', To: '+15550002222', CallDuration: '42' };
      await http().post('/api/webhooks/twilio/voice').type('form')
        .set('x-twilio-signature', twilioSig('/webhooks/twilio/voice', params)).send(params).expect(200);
      const calls = await prisma.call.findMany({ where: { userId: u.user.id } });
      expect(calls).toHaveLength(1);
      expect(calls[0].provider).toBe('TWILIO');
      expect(calls[0].status).toBe('completed');
      expect(calls[0].durationSeconds).toBe(42);
    });

    it('message status callback updates the outbound message', async () => {
      const u = await makeUser(app, prisma);
      const number = await ownedNumber(u.user.id, 'TWILIO', '+15550002222');
      await prisma.message.create({
        data: { userId: u.user.id, customerNumberId: number.id, provider: 'TWILIO', providerMessageId: 'SM_out_1', direction: 'OUTBOUND', from: '+15550002222', to: '+15559990000', body: 'out', status: 'SENT' },
      });
      const params = { MessageSid: 'SM_out_1', MessageStatus: 'delivered' };
      await http().post('/api/webhooks/twilio/status').type('form')
        .set('x-twilio-signature', twilioSig('/webhooks/twilio/status', params)).send(params).expect(201);
      const msg = await prisma.message.findUniqueOrThrow({ where: { providerMessageId: 'SM_out_1' } });
      expect(msg.status).toBe('DELIVERED');
    });
  });

  describe('stripe (configured)', () => {
    const secret = 'whsec_test_secret';
    const stripe = new Stripe('sk_test_dummy', { apiVersion: '2024-12-18.acacia' as any });

    beforeAll(() => {
      process.env.STRIPE_SECRET_KEY = 'sk_test_dummy';
      process.env.STRIPE_WEBHOOK_SECRET = secret;
    });

    it('rejects an invalid signature', async () => {
      await http().post('/api/webhooks/stripe').set('stripe-signature', 't=1,v1=bogus')
        .send(JSON.stringify({ id: 'evt_bad', type: 'checkout.session.completed', data: { object: {} } })).expect(400);
    });

    it('checkout.session.completed credits a top-up exactly once (idempotent)', async () => {
      const u = await makeUser(app, prisma);
      const payment = await prisma.payment.create({
        data: { userId: u.user.id, provider: 'STRIPE', amountCents: 2000, status: 'pending', purpose: 'TOPUP' },
      });
      const payload = JSON.stringify({
        id: 'evt_stripe_topup_1', object: 'event', type: 'checkout.session.completed',
        data: { object: { id: 'cs_test_1', object: 'checkout.session', payment_intent: 'pi_test_1', metadata: { purpose: 'TOPUP', paymentId: payment.id, userId: u.user.id } } },
      });
      const header = stripe.webhooks.generateTestHeaderString({ payload, secret });
      await http().post('/api/webhooks/stripe').set('stripe-signature', header).set('Content-Type', 'application/json').send(payload).expect(201);
      expect(await app.get(WalletService).balance(u.user.id)).toBe(2000);
      const paidPayment = await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
      expect(paidPayment.status).toBe('paid');
      expect(await prisma.invoice.count({ where: { userId: u.user.id } })).toBe(1);

      const replay = await http().post('/api/webhooks/stripe').set('stripe-signature', header).set('Content-Type', 'application/json').send(payload).expect(201);
      expect(replay.body.duplicate).toBe(true);
      expect(await app.get(WalletService).balance(u.user.id)).toBe(2000);
    });
  });
});
