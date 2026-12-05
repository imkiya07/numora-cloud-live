import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

async function main() {
  const seedPath = [path.join(__dirname, '../../design-seed.json'), path.join(__dirname, '../../../design-seed.json'), path.join(process.cwd(), '../../design-seed.json'), path.join(process.cwd(), 'design-seed.json')].find((p) => fs.existsSync(p));
  const seed = seedPath ? JSON.parse(fs.readFileSync(seedPath, 'utf8')) : {};

  // Roles (blueprint §2)
  for (const name of ['CUSTOMER', 'SUPPORT', 'FINANCE', 'SUPER_ADMIN'] as const) {
    await prisma.role.upsert({ where: { name }, create: { name }, update: {} });
  }
  console.log('Seeded roles: CUSTOMER, SUPPORT, FINANCE, SUPER_ADMIN');

  // Provider accounts — Telnyx is the default; Twilio is the second
  // implementation. Credentials live only in environment variables; the DB
  // stores which env vars hold them, never the secret values.
  await prisma.providerAccount.upsert({
    where: { provider: 'TELNYX' },
    create: { provider: 'TELNYX', displayName: 'Telnyx', isDefault: true, enabled: true, credentialsRef: 'TELNYX_API_KEY' },
    update: { displayName: 'Telnyx', credentialsRef: 'TELNYX_API_KEY' },
  });
  await prisma.providerAccount.upsert({
    where: { provider: 'TWILIO' },
    create: { provider: 'TWILIO', displayName: 'Twilio', isDefault: false, enabled: true, credentialsRef: 'TWILIO_ACCOUNT_SID,TWILIO_AUTH_TOKEN' },
    update: { displayName: 'Twilio', credentialsRef: 'TWILIO_ACCOUNT_SID,TWILIO_AUTH_TOKEN' },
  });
  console.log('Seeded provider accounts: TELNYX (default), TWILIO');

  // Country list with prices UNSET. A country becomes orderable only when an
  // admin publishes real prices. No retail prices are invented here.
  const countries: { code: string; name: string }[] = seed.countries || [];
  for (const c of countries) {
    await prisma.countryPrice.upsert({
      where: { countryCode: c.code },
      create: { countryCode: c.code, countryName: c.name, currency: 'USD', monthlyPriceCents: null, setupFeeCents: null, smsOutboundCents: null, smsInboundCents: null, voicePerMinuteCents: null, active: true },
      update: { countryName: c.name },
    });
  }
  console.log(`Seeded ${countries.length} countries with prices unset.`);

  // Global usage-rate fallbacks, also unpublished (null) until an admin sets them.
  for (const [key, label] of [['SMS_OUTBOUND', 'SMS — outbound message'], ['SMS_INBOUND', 'SMS — inbound message'], ['VOICE_MINUTE', 'Voice — per minute']] as const) {
    await prisma.usageRate.upsert({ where: { key }, create: { key, label, unitPriceCents: null }, update: { label } });
  }
  console.log('Seeded usage rates (unpublished). No pricing plans, no fake numbers, no fake users.');

  const settings: Record<string, any> = {
    brandName: seed.brand?.name || 'Numora Cloud',
    supportEmail: seed.brand?.supportEmail || 'support@numoracloud.com',
    hero: seed.hero || {},
    features: seed.features || [],
    faqs: seed.faqs || [],
  };
  for (const [key, value] of Object.entries(settings)) {
    await prisma.siteSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
  }
  console.log('Seeded site settings.');
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
