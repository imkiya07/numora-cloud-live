import { Body, Controller, Get, HttpStatus, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ApiError } from '../common/errors';
import { SendMessageDto } from '../common/dto';
import { JwtGuard } from '../common/guards';
import { TelecomService } from '../providers/telecom.service';
import { WalletService } from '../wallet/wallet.service';

/**
 * SMS inbox + send, and voice call history (blueprint §5, §9).
 * Outbound SMS is authorized against number ownership and balance, queued as
 * a Message row, then handed to the provider that owns the number. When that
 * provider is unconfigured the message is stored as FAILED with
 * errorCode PROVIDER_NOT_CONFIGURED and the API returns 503 — nothing is
 * ever shown as sent when it was not.
 */
@Controller()
@UseGuards(JwtGuard)
export class MessagingController {
  constructor(
    private prisma: PrismaService,
    private telecom: TelecomService,
    private wallet: WalletService,
  ) {}

  private async smsOutboundRate(countryCode: string): Promise<number> {
    const cp = await this.prisma.countryPrice.findUnique({ where: { countryCode } });
    if (cp?.smsOutboundCents != null) return cp.smsOutboundCents;
    const rate = await this.prisma.usageRate.findUnique({ where: { key: 'SMS_OUTBOUND' } });
    return rate?.unitPriceCents ?? 0;
  }

  @Get('messages')
  async messages(@Req() req: any, @Query() q: any) {
    const take = Math.min(Number(q.limit) || 50, 200);
    return this.prisma.message.findMany({
      where: {
        userId: req.user.id,
        ...(q.customerNumberId ? { customerNumberId: q.customerNumberId } : {}),
        ...(q.direction ? { direction: q.direction } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take,
    });
  }

  @Get('messages/:id')
  async message(@Param('id') id: string, @Req() req: any) {
    const m = await this.prisma.message.findFirst({ where: { id, userId: req.user.id } });
    if (!m) throw new ApiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Message not found.');
    return m;
  }

  @Post('messages/send')
  async send(@Body() dto: SendMessageDto, @Req() req: any) {
    const number = await this.prisma.customerNumber.findFirst({ where: { id: dto.customerNumberId, userId: req.user.id } });
    if (!number) throw new ApiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Number not found.');
    if (number.status !== 'ACTIVE') throw new ApiError(HttpStatus.BAD_REQUEST, 'NUMBER_NOT_ACTIVE', 'This number is not active.');
    if (!number.smsEnabled) throw new ApiError(HttpStatus.BAD_REQUEST, 'SMS_NOT_SUPPORTED', 'This number does not support SMS.');

    const rate = await this.smsOutboundRate(number.countryCode);
    if (rate > 0 && (await this.wallet.balance(req.user.id)) < rate) {
      throw new ApiError(HttpStatus.BAD_REQUEST, 'INSUFFICIENT_BALANCE', 'Your wallet balance is too low to send this message.');
    }

    const message = await this.prisma.message.create({
      data: {
        userId: req.user.id, customerNumberId: number.id, provider: number.provider,
        direction: 'OUTBOUND', from: number.phoneNumber, to: dto.to, body: dto.body, status: 'QUEUED',
      },
    });

    const provider = this.telecom.forKind(number.provider);
    if (!provider.configured) {
      await this.prisma.message.update({ where: { id: message.id }, data: { status: 'FAILED', errorCode: 'PROVIDER_NOT_CONFIGURED' } });
      throw new ApiError(HttpStatus.SERVICE_UNAVAILABLE, 'PROVIDER_NOT_CONFIGURED', `The ${provider.displayName} telecom provider is not configured on this server.`);
    }
    try {
      const result = await provider.sendSms(number.phoneNumber, dto.to, dto.body);
      const updated = await this.prisma.message.update({
        where: { id: message.id },
        data: { status: 'SENT', providerMessageId: result.providerMessageId || undefined, costCents: rate },
      });
      if (rate > 0) {
        await this.wallet.debit({
          userId: req.user.id, amountCents: rate, reason: 'SMS_CHARGE',
          referenceType: 'Message', referenceId: message.id, idempotencyKey: `sms:${message.id}`,
        });
        await this.prisma.usageRecord.create({
          data: { userId: req.user.id, kind: 'SMS_OUTBOUND', quantity: 1, amountCents: rate, relatedType: 'Message', relatedId: message.id },
        });
      }
      return updated;
    } catch (e: any) {
      await this.prisma.message.update({ where: { id: message.id }, data: { status: 'FAILED', errorCode: 'PROVIDER_ERROR' } });
      throw new ApiError(HttpStatus.BAD_GATEWAY, 'PROVIDER_ERROR', `The provider could not send this message: ${e?.message || 'unknown error'}`);
    }
  }

  @Get('calls')
  async calls(@Req() req: any, @Query() q: any) {
    const take = Math.min(Number(q.limit) || 50, 200);
    return this.prisma.call.findMany({
      where: { userId: req.user.id, ...(q.customerNumberId ? { customerNumberId: q.customerNumberId } : {}) },
      orderBy: { createdAt: 'desc' },
      take,
    });
  }

  @Get('calls/:id')
  async call(@Param('id') id: string, @Req() req: any) {
    const c = await this.prisma.call.findFirst({ where: { id, userId: req.user.id } });
    if (!c) throw new ApiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Call not found.');
    return c;
  }
}
