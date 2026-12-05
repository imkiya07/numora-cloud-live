import { Body, Controller, Delete, Get, HttpStatus, Param, Post, Req, UseGuards } from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { ApiError } from '../common/errors';
import { ApiKeyDto, TicketDto, TicketReplyDto, VerificationSubmitDto, WebhookEndpointDto } from '../common/dto';
import { JwtGuard } from '../common/guards';
import { WalletService } from '../wallet/wallet.service';

const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

/** Customer portal: overview, API keys, webhook endpoints, support tickets, notifications, sessions. */
@Controller('portal')
@UseGuards(JwtGuard)
export class PortalController {
  constructor(private prisma: PrismaService, private wallet: WalletService) {}

  @Get('overview')
  async overview(@Req() req: any) {
    const userId = req.user.id;
    const in30d = new Date(Date.now() + 30 * 24 * 3600 * 1000);
    const [activeNumbers, recentMessages, recentCalls, upcomingRenewals, wallet] = await Promise.all([
      this.prisma.customerNumber.count({ where: { userId, status: 'ACTIVE' } }),
      this.prisma.message.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 5 }),
      this.prisma.call.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 5 }),
      this.prisma.customerNumber.findMany({
        where: { userId, status: 'ACTIVE', nextRenewalAt: { lte: in30d, gte: new Date() } },
        orderBy: { nextRenewalAt: 'asc' }, take: 10,
      }),
      this.wallet.ensureWallet(userId),
    ]);
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    return {
      walletBalanceCents: wallet.balanceCents,
      activeNumbers,
      recentMessages,
      recentCalls,
      upcomingRenewals,
      emailVerified: !!user?.emailVerifiedAt,
    };
  }

  // ---- API keys (raw key shown once; only its sha256 is stored) ----
  @Get('api-keys')
  async apiKeys(@Req() req: any) {
    const keys = await this.prisma.apiKey.findMany({ where: { userId: req.user.id }, orderBy: { createdAt: 'desc' } });
    return keys.map((k) => ({ id: k.id, label: k.label, prefix: k.prefix, status: k.status, lastUsedAt: k.lastUsedAt, createdAt: k.createdAt }));
  }

  @Post('api-keys')
  async createApiKey(@Body() dto: ApiKeyDto, @Req() req: any) {
    const raw = `numora_live_${crypto.randomBytes(24).toString('base64url')}`;
    const key = await this.prisma.apiKey.create({
      data: { userId: req.user.id, label: dto.label, keyHash: sha256(raw), prefix: raw.slice(0, 16) },
    });
    return { id: key.id, label: key.label, prefix: key.prefix, secret: raw, createdAt: key.createdAt };
  }

  @Delete('api-keys/:id')
  async revokeApiKey(@Param('id') id: string, @Req() req: any) {
    const key = await this.prisma.apiKey.findFirst({ where: { id, userId: req.user.id } });
    if (!key) throw new ApiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'API key not found.');
    await this.prisma.apiKey.update({ where: { id }, data: { status: 'revoked', revokedAt: new Date() } });
    return { ok: true };
  }

  // ---- Webhook endpoints ----
  @Get('webhook-endpoints')
  webhookEndpoints(@Req() req: any) {
    return this.prisma.webhookEndpoint.findMany({ where: { userId: req.user.id }, orderBy: { createdAt: 'desc' } });
  }

  @Post('webhook-endpoints')
  createWebhookEndpoint(@Body() dto: WebhookEndpointDto, @Req() req: any) {
    return this.prisma.webhookEndpoint.create({ data: { userId: req.user.id, url: dto.url, events: dto.events || [] } });
  }

  @Delete('webhook-endpoints/:id')
  async deleteWebhookEndpoint(@Param('id') id: string, @Req() req: any) {
    const ep = await this.prisma.webhookEndpoint.findFirst({ where: { id, userId: req.user.id } });
    if (!ep) throw new ApiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Webhook endpoint not found.');
    await this.prisma.webhookEndpoint.delete({ where: { id } });
    return { ok: true };
  }

  // ---- Support tickets ----
  @Get('tickets')
  tickets(@Req() req: any) {
    return this.prisma.supportTicket.findMany({ where: { userId: req.user.id }, orderBy: { updatedAt: 'desc' }, include: { messages: { orderBy: { createdAt: 'asc' } } } });
  }

  @Post('tickets')
  async createTicket(@Body() dto: TicketDto, @Req() req: any) {
    return this.prisma.supportTicket.create({
      data: {
        userId: req.user.id, subject: dto.subject, priority: dto.priority || 'normal',
        messages: { create: { authorId: req.user.id, authorRole: 'customer', body: dto.body } },
      },
      include: { messages: true },
    });
  }

  @Post('tickets/:id/reply')
  async replyTicket(@Param('id') id: string, @Body() dto: TicketReplyDto, @Req() req: any) {
    const ticket = await this.prisma.supportTicket.findFirst({ where: { id, userId: req.user.id } });
    if (!ticket) throw new ApiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Ticket not found.');
    await this.prisma.ticketMessage.create({ data: { ticketId: id, authorId: req.user.id, authorRole: 'customer', body: dto.body } });
    await this.prisma.supportTicket.update({ where: { id }, data: { status: 'OPEN' } });
    return this.prisma.supportTicket.findUnique({ where: { id }, include: { messages: { orderBy: { createdAt: 'asc' } } } });
  }

  // ---- Notifications ----
  @Get('notifications')
  notifications(@Req() req: any) {
    return this.prisma.notification.findMany({ where: { userId: req.user.id }, orderBy: { createdAt: 'desc' }, take: 50 });
  }

  @Post('notifications/:id/read')
  async readNotification(@Param('id') id: string, @Req() req: any) {
    await this.prisma.notification.updateMany({ where: { id, userId: req.user.id }, data: { readAt: new Date() } });
    return { ok: true };
  }

  // ---- Sessions ----
  @Get('sessions')
  async sessions(@Req() req: any) {
    const rows = await this.prisma.session.findMany({
      where: { userId: req.user.id, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((s) => ({ id: s.id, userAgent: s.userAgent, ip: s.ip, createdAt: s.createdAt, expiresAt: s.expiresAt }));
  }

  @Delete('sessions/:id')
  async revokeSession(@Param('id') id: string, @Req() req: any) {
    await this.prisma.session.updateMany({ where: { id, userId: req.user.id }, data: { revokedAt: new Date() } });
    return { ok: true };
  }

  // ---- Verification (KYC) ----
  @Get('verification')
  async verification(@Req() req: any) {
    const user = await this.prisma.user.findUnique({ where: { id: req.user.id } });
    const latest = await this.prisma.customerVerification.findFirst({ where: { userId: req.user.id }, orderBy: { createdAt: 'desc' } });
    return { emailVerified: !!user?.emailVerifiedAt, identity: latest };
  }

  @Post('verification')
  async submitVerification(@Body() dto: VerificationSubmitDto, @Req() req: any) {
    const pending = await this.prisma.customerVerification.findFirst({
      where: { userId: req.user.id, status: 'PENDING' },
    });
    if (pending) {
      throw new ApiError(HttpStatus.CONFLICT, 'VERIFICATION_PENDING', 'You already have a verification under review.');
    }
    return this.prisma.customerVerification.create({
      data: {
        userId: req.user.id,
        status: 'PENDING',
        documentRef: dto.documentRef,
        notes: [dto.fullName, dto.documentType, dto.country].filter(Boolean).join(' · '),
      },
    });
  }
}
