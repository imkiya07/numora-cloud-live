import { Body, Controller, Delete, Get, HttpStatus, Param, Patch, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { ApiError } from '../common/errors';
import {
  AdminRoleDto, AdminUserStatusDto, CountryPriceDto, InventoryDto, InventoryUpdateDto, PricingPlanDto,
  RefundDto, RegisterDto, TicketReplyDto, UsageRateDto, WalletAdjustDto,
} from '../common/dto';
import { JwtGuard, Roles, RolesGuard, STAFF_ROLES } from '../common/guards';
import { AuthService } from '../auth/auth.service';
import { TelecomService } from '../providers/telecom.service';
import { StripeService } from '../stripe-svc/stripe.service';
import { WalletService } from '../wallet/wallet.service';
import { MailerService } from '../mailer/mailer.service';

const STAFF = STAFF_ROLES;

/** First-run admin setup (mirrors the NEXUS /admin/setup pattern). */
@Controller('admin/auth')
export class AdminAuthController {
  constructor(private prisma: PrismaService, private auth: AuthService) {}

  @Get('state')
  async state() {
    const admins = await this.prisma.userRole.count({ where: { role: { name: 'SUPER_ADMIN' } } });
    return { setupRequired: admins === 0 };
  }

  @Post('setup')
  async setup(@Body() dto: RegisterDto) {
    const admins = await this.prisma.userRole.count({ where: { role: { name: 'SUPER_ADMIN' } } });
    if (admins > 0) throw new ApiError(HttpStatus.FORBIDDEN, 'SETUP_CLOSED', 'Setup has already been completed.');
    const user = await this.prisma.user.create({
      data: { name: dto.name, email: dto.email.toLowerCase().trim(), passwordHash: await bcrypt.hash(dto.password, 10), emailVerifiedAt: new Date() },
    });
    await this.auth.assignRole(user.id, 'SUPER_ADMIN');
    await this.prisma.walletAccount.create({ data: { userId: user.id, balanceCents: 0 } });
    await this.prisma.auditLog.create({
      data: { actorId: user.id, actorEmail: user.email, actorRole: 'SUPER_ADMIN', action: 'admin.setup', entity: 'User', entityId: user.id },
    });
    return this.auth.tokenResponse(user);
  }
}

@Controller('admin')
@UseGuards(JwtGuard, RolesGuard)
export class AdminController {
  constructor(
    private prisma: PrismaService,
    private auth: AuthService,
    private telecom: TelecomService,
    private stripe: StripeService,
    private wallet: WalletService,
    private mailer: MailerService,
  ) {}

  private async audit(req: any, action: string, entity: string, entityId?: string, details?: any) {
    await this.prisma.auditLog.create({
      data: { actorId: req.user.id, actorEmail: req.user.email, actorRole: (req.user.roles || []).join(','), action, entity, entityId, details },
    });
  }

  // ------------------------------------------------------------- stats
  @Get('stats')
  @Roles(...STAFF)
  async stats() {
    const [users, activeNumbers, totalNumbers, orders, failedOrders, invoices, openTickets, messages, calls, walletAgg] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.customerNumber.count({ where: { status: 'ACTIVE' } }),
      this.prisma.customerNumber.count(),
      this.prisma.numberOrder.count(),
      this.prisma.numberOrder.count({ where: { status: 'FAILED' } }),
      this.prisma.invoice.findMany({ select: { amountCents: true } }),
      this.prisma.supportTicket.count({ where: { status: { in: ['OPEN', 'PENDING'] } } }),
      this.prisma.message.count(),
      this.prisma.call.count(),
      this.prisma.walletAccount.aggregate({ _sum: { balanceCents: true } }),
    ]);
    return {
      users,
      activeNumbers,
      totalNumbers,
      orders,
      failedOrders,
      revenueCents: invoices.reduce((s, i) => s + i.amountCents, 0),
      invoices: invoices.length,
      openTickets,
      messages,
      calls,
      walletLiabilityCents: walletAgg._sum.balanceCents ?? 0,
    };
  }

  // ------------------------------------------------------------- users
  @Get('users')
  @Roles(...STAFF)
  async users(@Query() q: any) {
    const take = Math.min(Number(q.limit) || 50, 200);
    const skip = Number(q.offset) || 0;
    const where: any = q.search
      ? { OR: [{ email: { contains: q.search, mode: 'insensitive' } }, { name: { contains: q.search, mode: 'insensitive' } }] }
      : {};
    const [rows, total] = await Promise.all([
      this.prisma.user.findMany({ where, orderBy: { createdAt: 'desc' }, take, skip, include: { roles: { include: { role: true } }, wallet: true } }),
      this.prisma.user.count({ where }),
    ]);
    return {
      total,
      users: rows.map((u) => ({
        id: u.id, name: u.name, email: u.email, status: u.status,
        emailVerified: !!u.emailVerifiedAt, roles: u.roles.map((r) => r.role.name),
        walletBalanceCents: u.wallet?.balanceCents ?? 0, createdAt: u.createdAt,
      })),
    };
  }

  @Get('users/:id')
  @Roles(...STAFF)
  async user(@Param('id') id: string) {
    const u = await this.prisma.user.findUnique({
      where: { id },
      include: {
        roles: { include: { role: true } }, wallet: true,
        numbers: { orderBy: { createdAt: 'desc' }, take: 20 },
        orders: { orderBy: { createdAt: 'desc' }, take: 20 },
        verifications: { orderBy: { createdAt: 'desc' }, take: 5 },
      },
    });
    if (!u) throw new ApiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'User not found.');
    return {
      id: u.id, name: u.name, email: u.email, status: u.status, emailVerified: !!u.emailVerifiedAt,
      roles: u.roles.map((r) => r.role.name), walletBalanceCents: u.wallet?.balanceCents ?? 0,
      createdAt: u.createdAt, numbers: u.numbers, orders: u.orders, verifications: u.verifications,
    };
  }

  @Post('users/:id/status')
  @Roles('SUPER_ADMIN')
  async setStatus(@Param('id') id: string, @Body() dto: AdminUserStatusDto, @Req() req: any) {
    const u = await this.prisma.user.update({ where: { id }, data: { status: dto.status as any } });
    await this.audit(req, 'user.status', 'User', id, { status: dto.status });
    return { id: u.id, status: u.status };
  }

  @Post('users/:id/role')
  @Roles('SUPER_ADMIN')
  async setRole(@Param('id') id: string, @Body() dto: AdminRoleDto, @Req() req: any) {
    const roles = await this.prisma.role.findMany();
    const target = roles.find((r) => r.name === dto.role);
    if (!target) throw new ApiError(HttpStatus.BAD_REQUEST, 'INVALID_ROLE', 'Unknown role.');
    // Staff roles replace each other; CUSTOMER is always kept for portal access.
    const staffIds = roles.filter((r) => r.name !== 'CUSTOMER').map((r) => r.id);
    await this.prisma.userRole.deleteMany({ where: { userId: id, roleId: { in: staffIds } } });
    if (dto.role !== 'CUSTOMER') {
      await this.prisma.userRole.create({ data: { userId: id, roleId: target.id } });
    }
    await this.audit(req, 'user.role', 'User', id, { role: dto.role });
    return { ok: true, roles: await this.auth.rolesOf(id) };
  }

  @Post('users/:id/wallet/adjust')
  @Roles('FINANCE', 'SUPER_ADMIN')
  async walletAdjust(@Param('id') id: string, @Body() dto: WalletAdjustDto, @Req() req: any) {
    if (dto.amountCents === 0) throw new ApiError(HttpStatus.BAD_REQUEST, 'INVALID_AMOUNT', 'Adjustment amount cannot be zero.');
    const entry = dto.amountCents > 0
      ? await this.wallet.credit({ userId: id, amountCents: dto.amountCents, reason: 'ADMIN_ADJUSTMENT', referenceType: 'AdminAdjustment', referenceId: dto.reason, createdById: req.user.id })
      : await this.wallet.debit({ userId: id, amountCents: -dto.amountCents, reason: 'ADMIN_ADJUSTMENT', referenceType: 'AdminAdjustment', referenceId: dto.reason, createdById: req.user.id });
    await this.audit(req, 'wallet.adjust', 'User', id, { amountCents: dto.amountCents, reason: dto.reason });
    return entry;
  }

  // ------------------------------------------------------------- providers
  @Get('providers')
  @Roles(...STAFF)
  async providers() {
    const rows = await this.prisma.providerAccount.findMany({ orderBy: { provider: 'asc' } });
    const statuses = await this.telecom.statuses();
    return rows.map((r) => ({
      ...statuses.find((s) => s.provider === r.provider),
      credentialsRef: r.credentialsRef,
    }));
  }

  @Post('providers/:provider/activate')
  @Roles('SUPER_ADMIN')
  async activateProvider(@Param('provider') provider: string, @Req() req: any) {
    if (!['TELNYX', 'TWILIO'].includes(provider)) throw new ApiError(HttpStatus.BAD_REQUEST, 'INVALID_PROVIDER', 'Unknown provider.');
    await this.prisma.providerAccount.updateMany({ data: { isDefault: false } });
    const row = await this.prisma.providerAccount.update({ where: { provider: provider as any }, data: { isDefault: true, enabled: true } });
    await this.audit(req, 'provider.activate', 'ProviderAccount', row.id, { provider });
    return this.providers();
  }

  // ------------------------------------------------------------- inventory
  @Get('inventory')
  @Roles(...STAFF)
  async inventory(@Query() q: any) {
    const take = Math.min(Number(q.limit) || 100, 500);
    return this.prisma.numberInventory.findMany({
      where: {
        ...(q.provider ? { provider: q.provider } : {}),
        ...(q.status ? { status: q.status } : {}),
        ...(q.countryCode ? { countryCode: q.countryCode.toUpperCase() } : {}),
      },
      orderBy: { createdAt: 'desc' }, take,
    });
  }

  @Post('inventory')
  @Roles('SUPER_ADMIN')
  async createInventory(@Body() dto: InventoryDto, @Req() req: any) {
    const row = await this.prisma.numberInventory.create({
      data: {
        provider: dto.provider as any, phoneNumber: dto.phoneNumber, countryCode: dto.countryCode.toUpperCase(),
        countryName: dto.countryName || '', type: dto.type || 'local',
        smsEnabled: dto.smsEnabled ?? false, voiceEnabled: dto.voiceEnabled ?? false,
        monthlyCostCents: dto.monthlyCostCents, providerRef: dto.providerRef,
      },
    });
    await this.audit(req, 'inventory.create', 'NumberInventory', row.id, { phoneNumber: row.phoneNumber });
    return row;
  }

  @Patch('inventory/:id')
  @Roles('SUPER_ADMIN')
  async updateInventory(@Param('id') id: string, @Body() dto: InventoryUpdateDto, @Req() req: any) {
    const row = await this.prisma.numberInventory.update({
      where: { id },
      data: {
        ...(dto.status ? { status: dto.status as any } : {}),
        ...(dto.smsEnabled !== undefined ? { smsEnabled: dto.smsEnabled } : {}),
        ...(dto.voiceEnabled !== undefined ? { voiceEnabled: dto.voiceEnabled } : {}),
      },
    });
    await this.audit(req, 'inventory.update', 'NumberInventory', row.id, { status: row.status });
    return row;
  }

  @Delete('inventory/:id')
  @Roles('SUPER_ADMIN')
  async deleteInventory(@Param('id') id: string, @Req() req: any) {
    await this.prisma.numberInventory.delete({ where: { id } });
    await this.audit(req, 'inventory.delete', 'NumberInventory', id);
    return { ok: true };
  }

  // ------------------------------------------------------------- pricing
  @Get('pricing/countries')
  @Roles(...STAFF)
  countries() {
    return this.prisma.countryPrice.findMany({ orderBy: { countryName: 'asc' } });
  }

  @Put('pricing/countries/:code')
  @Roles('SUPER_ADMIN')
  async setCountryPrice(@Param('code') code: string, @Body() dto: CountryPriceDto, @Req() req: any) {
    const row = await this.prisma.countryPrice.update({
      where: { countryCode: code.toUpperCase() },
      data: {
        monthlyPriceCents: dto.monthlyPriceCents, setupFeeCents: dto.setupFeeCents,
        smsOutboundCents: dto.smsOutboundCents, smsInboundCents: dto.smsInboundCents,
        voicePerMinuteCents: dto.voicePerMinuteCents, active: dto.active,
      },
    });
    await this.audit(req, 'pricing.country', 'CountryPrice', row.id, { code, ...dto });
    return row;
  }

  @Get('pricing/usage-rates')
  @Roles(...STAFF)
  usageRates() {
    return this.prisma.usageRate.findMany({ orderBy: { key: 'asc' } });
  }

  @Put('pricing/usage-rates/:key')
  @Roles('SUPER_ADMIN')
  async setUsageRate(@Param('key') key: string, @Body() dto: UsageRateDto, @Req() req: any) {
    const row = await this.prisma.usageRate.update({ where: { key }, data: { unitPriceCents: dto.unitPriceCents } });
    await this.audit(req, 'pricing.usageRate', 'UsageRate', row.id, { key, ...dto });
    return row;
  }

  @Get('pricing/plans')
  @Roles(...STAFF)
  plans() {
    return this.prisma.pricingPlan.findMany({ orderBy: { createdAt: 'asc' } });
  }

  @Post('pricing/plans')
  @Roles('SUPER_ADMIN')
  async createPlan(@Body() dto: PricingPlanDto, @Req() req: any) {
    const row = await this.prisma.pricingPlan.create({
      data: {
        name: dto.name, description: dto.description, monthlyFeeCents: dto.monthlyFeeCents ?? 0,
        includedSms: dto.includedSms ?? 0, includedVoiceMinutes: dto.includedVoiceMinutes ?? 0, active: dto.active ?? true,
      },
    });
    await this.audit(req, 'pricing.plan.create', 'PricingPlan', row.id, { name: row.name });
    return row;
  }

  @Delete('pricing/plans/:id')
  @Roles('SUPER_ADMIN')
  async deletePlan(@Param('id') id: string, @Req() req: any) {
    await this.prisma.pricingPlan.delete({ where: { id } });
    await this.audit(req, 'pricing.plan.delete', 'PricingPlan', id);
    return { ok: true };
  }

  // ------------------------------------------------------------- orders / payments
  @Get('orders')
  @Roles(...STAFF)
  orders(@Query() q: any) {
    const take = Math.min(Number(q.limit) || 100, 500);
    return this.prisma.numberOrder.findMany({
      where: { ...(q.status ? { status: q.status } : {}) },
      orderBy: { createdAt: 'desc' }, take,
      include: { user: { select: { email: true, name: true } } },
    });
  }

  @Get('payments')
  @Roles(...STAFF)
  payments() {
    return this.prisma.payment.findMany({ orderBy: { createdAt: 'desc' }, take: 200, include: { user: { select: { email: true } } } });
  }

  @Get('invoices')
  @Roles(...STAFF)
  invoices() {
    return this.prisma.invoice.findMany({ orderBy: { createdAt: 'desc' }, take: 200, include: { user: { select: { email: true } } } });
  }

  @Get('ledger')
  @Roles('FINANCE', 'SUPER_ADMIN')
  ledger() {
    return this.prisma.ledgerEntry.findMany({ orderBy: { createdAt: 'desc' }, take: 200 });
  }

  @Post('refunds')
  @Roles('FINANCE', 'SUPER_ADMIN')
  async refund(@Body() dto: RefundDto, @Req() req: any) {
    let payment: any = null;
    if (dto.paymentId) payment = await this.prisma.payment.findUnique({ where: { id: dto.paymentId } });
    if (!payment && dto.invoiceId) {
      const inv = await this.prisma.invoice.findUnique({ where: { id: dto.invoiceId } });
      if (inv?.paymentId) payment = await this.prisma.payment.findUnique({ where: { id: inv.paymentId } });
      if (!payment && inv) {
        const row = await this.prisma.refund.create({
          data: { userId: inv.userId, invoiceId: inv.id, amountCents: dto.amountCents, reason: dto.reason, status: 'RECORDED', createdById: req.user.id },
        });
        await this.audit(req, 'refund.record', 'Refund', row.id, { amountCents: dto.amountCents, reason: dto.reason });
        return row;
      }
    }
    if (!payment) throw new ApiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Payment not found for this refund.');
    if (dto.amountCents > payment.amountCents) throw new ApiError(HttpStatus.BAD_REQUEST, 'INVALID_AMOUNT', 'Refund cannot exceed the payment amount.');

    const row = await this.prisma.refund.create({
      data: { userId: payment.userId, paymentId: payment.id, invoiceId: dto.invoiceId, amountCents: dto.amountCents, reason: dto.reason, status: 'RECORDED', createdById: req.user.id },
    });
    if (payment.provider === 'WALLET') {
      await this.wallet.credit({
        userId: payment.userId, amountCents: dto.amountCents, reason: 'REFUND',
        referenceType: 'Refund', referenceId: row.id, idempotencyKey: `refund:${row.id}`, createdById: req.user.id,
      });
      await this.prisma.refund.update({ where: { id: row.id }, data: { status: 'PROCESSED' } });
    } else if (payment.provider === 'STRIPE' && this.stripe.configured && payment.stripePaymentIntentId) {
      const stripeRefundId = await this.stripe.refund(payment.stripePaymentIntentId, dto.amountCents);
      await this.prisma.refund.update({ where: { id: row.id }, data: { status: 'PROCESSED', stripeRefundId } });
    }
    await this.prisma.payment.update({
      where: { id: payment.id },
      data: { status: dto.amountCents >= payment.amountCents ? 'refunded' : 'partially_refunded' },
    });
    await this.audit(req, 'refund.create', 'Refund', row.id, { amountCents: dto.amountCents, reason: dto.reason, paymentId: payment.id });
    return this.prisma.refund.findUnique({ where: { id: row.id } });
  }

  // ------------------------------------------------------------- tickets
  @Get('tickets')
  @Roles(...STAFF)
  tickets() {
    return this.prisma.supportTicket.findMany({
      orderBy: { updatedAt: 'desc' }, take: 200,
      include: { user: { select: { email: true, name: true } }, messages: { orderBy: { createdAt: 'asc' } } },
    });
  }

  @Post('tickets/:id/reply')
  @Roles('SUPPORT', 'SUPER_ADMIN')
  async replyTicket(@Param('id') id: string, @Body() dto: TicketReplyDto, @Req() req: any) {
    const ticket = await this.prisma.supportTicket.findUnique({ where: { id } });
    if (!ticket) throw new ApiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Ticket not found.');
    await this.prisma.ticketMessage.create({ data: { ticketId: id, authorId: req.user.id, authorRole: 'staff', body: dto.body } });
    await this.prisma.supportTicket.update({ where: { id }, data: { status: 'PENDING' } });
    return this.prisma.supportTicket.findUnique({ where: { id }, include: { messages: { orderBy: { createdAt: 'asc' } } } });
  }

  @Post('tickets/:id/close')
  @Roles('SUPPORT', 'SUPER_ADMIN')
  async closeTicket(@Param('id') id: string, @Req() req: any) {
    await this.prisma.supportTicket.update({ where: { id }, data: { status: 'CLOSED' } });
    await this.audit(req, 'ticket.close', 'SupportTicket', id);
    return { ok: true };
  }

  // ------------------------------------------------------------- audit + settings
  @Get('audit-logs')
  @Roles('FINANCE', 'SUPER_ADMIN')
  auditLogs() {
    return this.prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 200 });
  }

  @Get('settings')
  @Roles(...STAFF)
  async settings() {
    const rows = await this.prisma.siteSetting.findMany();
    const map: Record<string, any> = {};
    for (const r of rows) map[r.key] = r.value;
    const providers = await this.telecom.statuses();
    return {
      settings: map,
      providers,
      stripeConfigured: this.stripe.configured,
      mailerConfigured: this.mailer.configured,
    };
  }

  @Put('settings')
  @Roles('SUPER_ADMIN')
  async updateSettings(@Body() body: Record<string, any>, @Req() req: any) {
    const allowed = ['brandName', 'supportEmail', 'hero', 'features', 'faqs'];
    for (const key of allowed) {
      if (body[key] !== undefined) {
        await this.prisma.siteSetting.upsert({ where: { key }, create: { key, value: body[key] }, update: { value: body[key] } });
      }
    }
    await this.audit(req, 'settings.update', 'SiteSetting', undefined, { keys: Object.keys(body) });
    return this.settings();
  }
}
