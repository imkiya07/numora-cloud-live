import { HttpStatus, Injectable } from '@nestjs/common';
import { NumberOrder, OrderStatus, ProviderKind } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ApiError, paymentsNotConfigured, providerNotConfigured } from '../common/errors';
import { CreateOrderDto, SearchNumbersDto } from '../common/dto';
import { TelecomService } from '../providers/telecom.service';
import { WalletService } from '../wallet/wallet.service';
import { StripeService } from '../stripe-svc/stripe.service';
import { createInvoice } from '../common/invoice';

export interface SearchResultItem {
  phoneNumber: string;
  countryCode: string;
  type: string;
  smsEnabled: boolean;
  voiceEnabled: boolean;
  source: 'inventory' | 'provider';
  provider: ProviderKind;
  inventoryId?: string;
  monthlyPriceCents: number | null;
  setupFeeCents: number | null;
  priceSet: boolean;
}

/**
 * Number search + order workflow (blueprint §8).
 *
 * State machine: PENDING_PAYMENT → PAID → PROVISIONING → ACTIVE, with
 * FAILED → REFUNDED when provisioning cannot complete after a wallet charge
 * (the refund is an idempotent ledger credit). Card orders wait in
 * PENDING_PAYMENT until the Stripe webhook confirms payment.
 *
 * Honesty rules: a country is orderable only after an admin publishes prices
 * (PRICE_NOT_SET otherwise); provider operations on an unconfigured provider
 * fail with PROVIDER_NOT_CONFIGURED — numbers are never invented.
 */
@Injectable()
export class NumbersService {
  constructor(
    private prisma: PrismaService,
    private telecom: TelecomService,
    private wallet: WalletService,
    private stripe: StripeService,
  ) {}

  private async countryPrice(countryCode: string) {
    return this.prisma.countryPrice.findUnique({ where: { countryCode: countryCode.toUpperCase() } });
  }

  async search(dto: SearchNumbersDto): Promise<{ provider: ProviderKind; providerConfigured: boolean; results: SearchResultItem[] }> {
    const countryCode = dto.countryCode.toUpperCase();
    const price = await this.countryPrice(countryCode);
    const priceFields = {
      monthlyPriceCents: price?.monthlyPriceCents ?? null,
      setupFeeCents: price?.setupFeeCents ?? null,
      priceSet: !!price && price.monthlyPriceCents != null,
    };

    const inventory = await this.prisma.numberInventory.findMany({
      where: {
        status: 'AVAILABLE',
        countryCode,
        ...(dto.type ? { type: dto.type } : {}),
        ...(dto.sms ? { smsEnabled: true } : {}),
        ...(dto.voice ? { voiceEnabled: true } : {}),
      },
      take: 50,
    });
    const results: SearchResultItem[] = inventory.map((n) => ({
      phoneNumber: n.phoneNumber, countryCode: n.countryCode, type: n.type,
      smsEnabled: n.smsEnabled, voiceEnabled: n.voiceEnabled,
      source: 'inventory', provider: n.provider, inventoryId: n.id, ...priceFields,
    }));

    const provider = await this.telecom.active();
    if (provider.configured) {
      const live = await provider.searchNumbers({ countryCode, type: dto.type, areaCode: dto.areaCode, sms: dto.sms, voice: dto.voice, limit: 20 });
      const seen = new Set(results.map((r) => r.phoneNumber));
      for (const c of live) {
        if (seen.has(c.phoneNumber)) continue;
        results.push({ ...c, source: 'provider', provider: provider.kind, ...priceFields });
      }
      return { provider: provider.kind, providerConfigured: true, results };
    }
    if (results.length === 0) throw providerNotConfigured(provider.displayName);
    return { provider: provider.kind, providerConfigured: false, results };
  }

  async createOrder(user: { id: string }, dto: CreateOrderDto) {
    if (dto.idempotencyKey) {
      const existing = await this.prisma.numberOrder.findUnique({ where: { idempotencyKey: dto.idempotencyKey } });
      if (existing) return { order: existing };
    }
    const dbUser = await this.prisma.user.findUnique({ where: { id: user.id } });
    if (!dbUser?.emailVerifiedAt) {
      throw new ApiError(HttpStatus.FORBIDDEN, 'EMAIL_NOT_VERIFIED', 'Verify your email address before ordering a number.');
    }
    const countryCode = dto.countryCode.toUpperCase();
    const price = await this.countryPrice(countryCode);
    if (!price || !price.active || price.monthlyPriceCents == null) {
      throw new ApiError(HttpStatus.BAD_REQUEST, 'PRICE_NOT_SET', `Pricing for ${countryCode} has not been published yet, so numbers there cannot be ordered.`);
    }
    const setupFeeCents = price.setupFeeCents ?? 0;
    const monthlyPriceCents = price.monthlyPriceCents;
    const total = setupFeeCents + monthlyPriceCents;

    let inventory: any = null;
    let providerKind: ProviderKind;
    let phoneNumber: string | undefined = dto.phoneNumber;
    if (dto.inventoryId) {
      inventory = await this.prisma.numberInventory.findUnique({ where: { id: dto.inventoryId } });
      if (!inventory || inventory.status !== 'AVAILABLE') {
        throw new ApiError(HttpStatus.BAD_REQUEST, 'NUMBER_UNAVAILABLE', 'That number is no longer available.');
      }
      providerKind = inventory.provider;
      phoneNumber = inventory.phoneNumber;
    } else {
      if (!phoneNumber) throw new ApiError(HttpStatus.BAD_REQUEST, 'NUMBER_REQUIRED', 'Choose a number from search results first.');
      providerKind = await this.telecom.defaultKind();
    }

    if (dto.paymentMethod === 'card') {
      if (!this.stripe.configured) throw paymentsNotConfigured();
      const order = await this.prisma.numberOrder.create({
        data: {
          userId: user.id, provider: providerKind, countryCode, phoneNumber, inventoryId: inventory?.id,
          numberType: dto.numberType || inventory?.type || 'local',
          smsRequired: dto.smsRequired ?? inventory?.smsEnabled ?? true,
          voiceRequired: dto.voiceRequired ?? inventory?.voiceEnabled ?? false,
          status: OrderStatus.PENDING_PAYMENT, paymentMethod: 'card',
          setupFeeCents, monthlyPriceCents, idempotencyKey: dto.idempotencyKey,
        },
      });
      const web = (process.env.WEB_ORIGIN || 'http://localhost:3000').replace(/\/$/, '');
      const session = await this.stripe.createCheckoutSession({
        amountCents: total,
        productName: `Numora Cloud number ${phoneNumber} (${countryCode}) — first month + setup`,
        successUrl: `${web}/dashboard/buy?order=${order.id}&paid=1`,
        cancelUrl: `${web}/dashboard/buy?order=${order.id}&canceled=1`,
        metadata: { orderId: order.id, userId: user.id, purpose: 'NUMBER_ORDER' },
      });
      const payment = await this.prisma.payment.create({
        data: { userId: user.id, provider: 'STRIPE', amountCents: total, status: 'pending', purpose: 'NUMBER_ORDER', stripeCheckoutSessionId: session.id, orderId: order.id },
      });
      return { order, payment, checkoutUrl: session.url };
    }

    // Wallet payment: charge first (idempotent), then provision.
    const order = await this.prisma.numberOrder.create({
      data: {
        userId: user.id, provider: providerKind, countryCode, phoneNumber, inventoryId: inventory?.id,
        numberType: dto.numberType || inventory?.type || 'local',
        smsRequired: dto.smsRequired ?? inventory?.smsEnabled ?? true,
        voiceRequired: dto.voiceRequired ?? inventory?.voiceEnabled ?? false,
        status: OrderStatus.PENDING_PAYMENT, paymentMethod: 'wallet',
        setupFeeCents, monthlyPriceCents, idempotencyKey: dto.idempotencyKey,
      },
    });
    try {
      await this.wallet.debit({
        userId: user.id, amountCents: total, reason: 'NUMBER_PURCHASE',
        referenceType: 'NumberOrder', referenceId: order.id, idempotencyKey: `order:${order.id}:charge`,
      });
    } catch (e) {
      await this.prisma.numberOrder.update({ where: { id: order.id }, data: { status: OrderStatus.CANCELED, failureReason: 'INSUFFICIENT_BALANCE' } });
      throw e;
    }
    const payment = await this.prisma.payment.create({
      data: { userId: user.id, provider: 'WALLET', amountCents: total, status: 'paid', purpose: 'NUMBER_ORDER', orderId: order.id },
    });
    await this.prisma.numberOrder.update({ where: { id: order.id }, data: { status: OrderStatus.PAID, totalChargedCents: total } });
    await createInvoice(this.prisma, {
      userId: user.id, amountCents: total, paymentId: payment.id, orderId: order.id,
      description: `Virtual number ${phoneNumber} (${countryCode}) — setup + first month`,
    });
    const provisioned = await this.provision(order.id);
    return { order: provisioned, payment };
  }

  /** Called by the Stripe webhook after a card order's checkout completes. */
  async completeCardOrder(orderId: string, paymentIntentId?: string) {
    const order = await this.prisma.numberOrder.findUnique({ where: { id: orderId } });
    if (!order || order.status !== OrderStatus.PENDING_PAYMENT) return order;
    const total = order.setupFeeCents + order.monthlyPriceCents;
    const payment = await this.prisma.payment.updateMany({
      where: { orderId: order.id, status: 'pending' },
      data: { status: 'paid', stripePaymentIntentId: paymentIntentId },
    });
    const paymentRow = await this.prisma.payment.findFirst({ where: { orderId: order.id }, orderBy: { createdAt: 'desc' } });
    await this.prisma.numberOrder.update({ where: { id: order.id }, data: { status: OrderStatus.PAID, totalChargedCents: total } });
    await createInvoice(this.prisma, {
      userId: order.userId, amountCents: total, paymentId: paymentRow?.id, orderId: order.id,
      description: `Virtual number ${order.phoneNumber} (${order.countryCode}) — setup + first month`,
    });
    void payment;
    return this.provision(order.id);
  }

  /** Provisioning step shared by wallet and card flows. Never throws for provider problems — it records FAILED and refunds wallet charges. */
  async provision(orderId: string): Promise<NumberOrder> {
    const order = await this.prisma.numberOrder.update({ where: { id: orderId }, data: { status: OrderStatus.PROVISIONING } });
    try {
      let providerNumberId: string | undefined;
      let providerOrderId: string | undefined = order.providerOrderId || undefined;
      let smsEnabled = order.smsRequired;
      let voiceEnabled = order.voiceRequired;
      let type = order.numberType;

      if (order.inventoryId) {
        const inv = await this.prisma.numberInventory.findUnique({ where: { id: order.inventoryId } });
        if (!inv || inv.status !== 'AVAILABLE') throw new Error('NUMBER_UNAVAILABLE');
        await this.prisma.numberInventory.update({ where: { id: inv.id }, data: { status: 'SOLD' } });
        providerNumberId = inv.providerRef || inv.phoneNumber;
        smsEnabled = inv.smsEnabled; voiceEnabled = inv.voiceEnabled; type = inv.type;
      } else {
        const provider = this.telecom.forKind(order.provider);
        if (!provider.configured) throw providerNotConfigured(provider.displayName);
        const result = await provider.orderNumber(order.phoneNumber || '');
        providerOrderId = result.providerOrderId;
        providerNumberId = result.providerNumberId;
      }

      const now = new Date();
      const periodEnd = new Date(now); periodEnd.setMonth(periodEnd.getMonth() + 1);
      const number = await this.prisma.customerNumber.create({
        data: {
          userId: order.userId, provider: order.provider, phoneNumber: order.phoneNumber || '',
          countryCode: order.countryCode, type, smsEnabled, voiceEnabled,
          status: 'ACTIVE', providerNumberId, inventoryId: order.inventoryId,
          monthlyPriceCents: order.monthlyPriceCents, nextRenewalAt: periodEnd,
        },
      });
      await this.prisma.subscription.create({
        data: {
          userId: order.userId, customerNumberId: number.id, status: 'active', source: 'order',
          monthlyPriceCents: order.monthlyPriceCents, currentPeriodStart: now, currentPeriodEnd: periodEnd,
        },
      });
      await this.prisma.notification.create({
        data: { userId: order.userId, type: 'NUMBER_ACTIVE', title: 'Your number is active', body: `${number.phoneNumber} is ready to use.` },
      });
      return this.prisma.numberOrder.update({
        where: { id: order.id },
        data: { status: OrderStatus.ACTIVE, providerOrderId },
      });
    } catch (e: any) {
      const reason = e?.response?.code || e?.code || (e instanceof Error ? e.message : 'PROVISIONING_FAILED');
      const failed = await this.prisma.numberOrder.update({
        where: { id: order.id },
        data: { status: OrderStatus.FAILED, failureReason: String(reason).slice(0, 200) },
      });
      if (order.paymentMethod === 'wallet' && order.totalChargedCents > 0) {
        await this.wallet.credit({
          userId: order.userId, amountCents: order.totalChargedCents, reason: 'NUMBER_REFUND',
          referenceType: 'NumberOrder', referenceId: order.id, idempotencyKey: `order:${order.id}:refund`,
        });
        await this.prisma.refund.create({
          data: { userId: order.userId, amountCents: order.totalChargedCents, reason: `Automatic refund: provisioning failed (${String(reason).slice(0, 120)})`, status: 'RECORDED' },
        });
        await this.prisma.numberOrder.update({ where: { id: order.id }, data: { status: OrderStatus.REFUNDED } });
        return this.prisma.numberOrder.findUniqueOrThrow({ where: { id: order.id } });
      }
      return failed;
    }
  }

  async myNumbers(userId: string) {
    return this.prisma.customerNumber.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } });
  }

  async myOrders(userId: string) {
    return this.prisma.numberOrder.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 100 });
  }

  async release(userId: string, customerNumberId: string) {
    const number = await this.prisma.customerNumber.findFirst({ where: { id: customerNumberId, userId } });
    if (!number) throw new ApiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Number not found.');
    if (number.status === 'RELEASED') return number;
    if (number.providerNumberId && !number.inventoryId) {
      const provider = this.telecom.forKind(number.provider);
      if (!provider.configured) throw providerNotConfigured(provider.displayName);
      try {
        await provider.releaseNumber(number.providerNumberId);
      } catch (e: any) {
        throw new ApiError(HttpStatus.BAD_GATEWAY, 'PROVIDER_ERROR', `The provider could not release this number: ${e?.message || 'unknown error'}`);
      }
    }
    const updated = await this.prisma.customerNumber.update({
      where: { id: number.id },
      data: { status: 'RELEASED', releasedAt: new Date() },
    });
    await this.prisma.subscription.updateMany({
      where: { customerNumberId: number.id, status: 'active' },
      data: { status: 'canceled' },
    });
    if (number.inventoryId) {
      await this.prisma.numberInventory.update({ where: { id: number.inventoryId }, data: { status: 'AVAILABLE' } });
    }
    return updated;
  }
}
