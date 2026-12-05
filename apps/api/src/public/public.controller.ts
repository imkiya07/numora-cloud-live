import { Controller, Get } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { StripeService } from '../stripe-svc/stripe.service';
import { TelecomService } from '../providers/telecom.service';

/** Public marketing data. Everything comes from the database; prices are only present where an admin has published them. */
@Controller('public')
export class PublicController {
  constructor(
    private prisma: PrismaService,
    private stripe: StripeService,
    private telecom: TelecomService,
  ) {}

  @Get('site')
  async site() {
    const rows = await this.prisma.siteSetting.findMany();
    const map: Record<string, any> = {};
    for (const r of rows) map[r.key] = r.value;
    const providers = await this.telecom.statuses();
    return {
      brandName: map.brandName || 'Numora Cloud',
      supportEmail: map.supportEmail || 'support@numoracloud.com',
      hero: map.hero || {},
      features: map.features || [],
      faqs: map.faqs || [],
      paymentsConfigured: this.stripe.configured,
      providers: providers.map((p) => ({ provider: p.provider, displayName: p.displayName, configured: p.configured, isDefault: p.isDefault })),
    };
  }

  @Get('countries')
  async countries() {
    const rows = await this.prisma.countryPrice.findMany({ where: { active: true }, orderBy: { countryName: 'asc' } });
    return rows.map((c) => ({
      countryCode: c.countryCode,
      countryName: c.countryName,
      currency: c.currency,
      priceSet: c.monthlyPriceCents != null,
      monthlyPriceCents: c.monthlyPriceCents,
      setupFeeCents: c.setupFeeCents,
      smsOutboundCents: c.smsOutboundCents,
      smsInboundCents: c.smsInboundCents,
      voicePerMinuteCents: c.voicePerMinuteCents,
    }));
  }

  @Get('pricing')
  async pricing() {
    const [countries, rates, plans] = await Promise.all([
      this.countries(),
      this.prisma.usageRate.findMany({ orderBy: { key: 'asc' } }),
      this.prisma.pricingPlan.findMany({ where: { active: true }, orderBy: { createdAt: 'asc' } }),
    ]);
    return {
      countries,
      usageRates: rates.map((r) => ({ key: r.key, label: r.label, unitPriceCents: r.unitPriceCents })),
      plans: plans.map((p) => ({
        id: p.id, name: p.name, description: p.description,
        monthlyFeeCents: p.monthlyFeeCents, includedSms: p.includedSms, includedVoiceMinutes: p.includedVoiceMinutes,
      })),
    };
  }
}
