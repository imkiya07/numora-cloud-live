import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { AuthService } from '../src/auth/auth.service';

const TABLES = [
  'WebhookEvent', 'Notification', 'TicketMessage', 'SupportTicket', 'AuditLog',
  'WebhookEndpoint', 'ApiKey', 'Refund', 'LedgerEntry', 'WalletAccount',
  'Invoice', 'Payment', 'UsageRecord', 'Call', 'Message', 'UsageRate',
  'CountryPrice', 'PricingPlan', 'Subscription', 'NumberOrder', 'CustomerNumber',
  'NumberInventory', 'ProviderAccount', 'CustomerVerification', 'VerificationToken',
  'Session', 'UserRole', 'Role', 'User', 'SiteSetting',
];

export async function truncate(prisma: PrismaService) {
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${TABLES.map((t) => `"${t}"`).join(',')} RESTART IDENTITY CASCADE`);
}

export async function seedBase(prisma: PrismaService) {
  for (const name of ['CUSTOMER', 'SUPPORT', 'FINANCE', 'SUPER_ADMIN'] as const) {
    await prisma.role.create({ data: { name } });
  }
  await prisma.providerAccount.create({ data: { provider: 'TELNYX', displayName: 'Telnyx', isDefault: true, enabled: true, credentialsRef: 'TELNYX_API_KEY' } });
  await prisma.providerAccount.create({ data: { provider: 'TWILIO', displayName: 'Twilio', isDefault: false, enabled: true, credentialsRef: 'TWILIO_ACCOUNT_SID,TWILIO_AUTH_TOKEN' } });
  // US is fully priced; GB exists with prices unset (not orderable).
  await prisma.countryPrice.create({
    data: { countryCode: 'US', countryName: 'United States', monthlyPriceCents: 500, setupFeeCents: 100, smsOutboundCents: 2, smsInboundCents: 1, voicePerMinuteCents: 3, active: true },
  });
  await prisma.countryPrice.create({ data: { countryCode: 'GB', countryName: 'United Kingdom', active: true } });
  for (const [key, label] of [['SMS_OUTBOUND', 'SMS — outbound'], ['SMS_INBOUND', 'SMS — inbound'], ['VOICE_MINUTE', 'Voice — per minute']] as const) {
    await prisma.usageRate.create({ data: { key, label, unitPriceCents: null } });
  }
}

export async function createApp(): Promise<{ app: INestApplication; prisma: PrismaService }> {
  const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = mod.createNestApplication({ rawBody: true });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.init();
  const prisma = app.get(PrismaService);
  await truncate(prisma);
  await seedBase(prisma);
  return { app, prisma };
}

let counter = 0;
export async function makeUser(
  app: INestApplication,
  prisma: PrismaService,
  opts: { roles?: string[]; verified?: boolean; balanceCents?: number } = {},
) {
  counter += 1;
  const email = `user${counter}-${Date.now()}@example.com`;
  const password = 'password123';
  const auth = app.get(AuthService);
  const user = await prisma.user.create({
    data: {
      name: `Test User ${counter}`, email, passwordHash: await bcrypt.hash(password, 10),
      emailVerifiedAt: opts.verified === false ? null : new Date(),
    },
  });
  await auth.assignRole(user.id, 'CUSTOMER');
  for (const r of opts.roles || []) await auth.assignRole(user.id, r as any);
  await prisma.walletAccount.create({ data: { userId: user.id, balanceCents: opts.balanceCents || 0 } });
  const login = await auth.login(email, password);
  return { user, email, password, token: login.token, refreshToken: login.refreshToken };
}

/** A test double for a provider implementation — used ONLY inside tests to exercise the success path of the order state machine. Production code never invents provider results. */
export function fakeProvider(kind: 'TELNYX' | 'TWILIO', opts: { failOrder?: boolean } = {}) {
  return {
    kind,
    displayName: kind === 'TELNYX' ? 'Telnyx' : 'Twilio',
    configured: true,
    async searchNumbers() {
      return [{ phoneNumber: '+15550001111', countryCode: 'US', type: 'local', smsEnabled: true, voiceEnabled: true, providerRef: '+15550001111' }];
    },
    async orderNumber(phoneNumber: string) {
      if (opts.failOrder) throw new Error('provider rejected the order');
      return { providerOrderId: 'ord_test_1', providerNumberId: `pn_${phoneNumber}` };
    },
    async releaseNumber() { /* no-op */ },
    async sendSms() { return { providerMessageId: 'msg_test_1', status: 'queued' }; },
  };
}

export function installFakeProvider(app: INestApplication, kind: 'TELNYX' | 'TWILIO', fake: any) {
  const { TelecomService } = require('../src/providers/telecom.service');
  const telecom = app.get(TelecomService);
  (telecom as any).impls[kind] = fake;
}

export function restoreRealProvider(app: INestApplication, kind: 'TELNYX' | 'TWILIO') {
  const { TelecomService } = require('../src/providers/telecom.service');
  const { TelnyxProvider } = require('../src/providers/telnyx.provider');
  const { TwilioProvider } = require('../src/providers/twilio.provider');
  const telecom = app.get(TelecomService);
  (telecom as any).impls[kind] = kind === 'TELNYX' ? new TelnyxProvider() : new TwilioProvider();
}
