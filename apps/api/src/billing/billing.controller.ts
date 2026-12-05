import { Body, Controller, Get, Post, Query, Req, UseGuards } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { JwtGuard } from '../common/guards';
import { TopupDto } from '../common/dto';
import { paymentsNotConfigured } from '../common/errors';
import { StripeService } from '../stripe-svc/stripe.service';
import { WalletService } from '../wallet/wallet.service';

/** Customer billing: wallet + ledger, Stripe top-up, invoices, payments, subscriptions (blueprint §10). */
@Controller('billing')
@UseGuards(JwtGuard)
export class BillingController {
  constructor(
    private prisma: PrismaService,
    private stripe: StripeService,
    private wallet: WalletService,
  ) {}

  @Get('wallet')
  async walletInfo(@Req() req: any) {
    const wallet = await this.wallet.ensureWallet(req.user.id);
    return { balanceCents: wallet.balanceCents, currency: wallet.currency };
  }

  @Get('ledger')
  async ledger(@Req() req: any, @Query() q: any) {
    const take = Math.min(Number(q.limit) || 50, 200);
    return this.prisma.ledgerEntry.findMany({ where: { userId: req.user.id }, orderBy: { createdAt: 'desc' }, take });
  }

  @Post('topup')
  async topup(@Body() dto: TopupDto, @Req() req: any) {
    if (!this.stripe.configured) throw paymentsNotConfigured();
    const payment = await this.prisma.payment.create({
      data: { userId: req.user.id, provider: 'STRIPE', amountCents: dto.amountCents, status: 'pending', purpose: 'TOPUP' },
    });
    const web = (process.env.WEB_ORIGIN || 'http://localhost:3000').replace(/\/$/, '');
    const session = await this.stripe.createCheckoutSession({
      amountCents: dto.amountCents,
      productName: 'Numora Cloud wallet top-up',
      successUrl: `${web}/dashboard/billing?topup=success`,
      cancelUrl: `${web}/dashboard/billing?topup=canceled`,
      metadata: { paymentId: payment.id, userId: req.user.id, purpose: 'TOPUP' },
    });
    await this.prisma.payment.update({ where: { id: payment.id }, data: { stripeCheckoutSessionId: session.id } });
    return { checkoutUrl: session.url, paymentId: payment.id };
  }

  @Get('invoices')
  invoices(@Req() req: any) {
    return this.prisma.invoice.findMany({ where: { userId: req.user.id }, orderBy: { createdAt: 'desc' }, take: 100 });
  }

  @Get('payments')
  payments(@Req() req: any) {
    return this.prisma.payment.findMany({ where: { userId: req.user.id }, orderBy: { createdAt: 'desc' }, take: 100 });
  }

  @Get('subscriptions')
  subscriptions(@Req() req: any) {
    return this.prisma.subscription.findMany({
      where: { userId: req.user.id },
      include: { customerNumber: { select: { phoneNumber: true, countryCode: true, status: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  @Get('usage')
  usage(@Req() req: any) {
    return this.prisma.usageRecord.findMany({ where: { userId: req.user.id }, orderBy: { createdAt: 'desc' }, take: 100 });
  }
}
