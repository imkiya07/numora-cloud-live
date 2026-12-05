import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { WalletService } from '../src/wallet/wallet.service';
import { createApp, fakeProvider, installFakeProvider, makeUser, restoreRealProvider } from './helpers';

describe('numbers: search + order state machine', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => { ({ app, prisma } = await createApp()); });
  afterAll(async () => { await app.close(); });

  it('search with an unconfigured provider and empty inventory → 503 PROVIDER_NOT_CONFIGURED', async () => {
    const u = await makeUser(app, prisma);
    const res = await http().get('/api/numbers/search?countryCode=US').set('Authorization', `Bearer ${u.token}`).expect(503);
    expect(res.body.code).toBe('PROVIDER_NOT_CONFIGURED');
  });

  it('search returns live provider results when the provider is configured (test double)', async () => {
    installFakeProvider(app, 'TELNYX', fakeProvider('TELNYX'));
    const u = await makeUser(app, prisma);
    const res = await http().get('/api/numbers/search?countryCode=US').set('Authorization', `Bearer ${u.token}`).expect(200);
    expect(res.body.providerConfigured).toBe(true);
    expect(res.body.results).toHaveLength(1);
    expect(res.body.results[0].phoneNumber).toBe('+15550001111');
    expect(res.body.results[0].monthlyPriceCents).toBe(500);
    expect(res.body.results[0].priceSet).toBe(true);
  });

  it('order for a country without published prices → 400 PRICE_NOT_SET', async () => {
    const u = await makeUser(app, prisma, { balanceCents: 10000 });
    const res = await http().post('/api/numbers/orders').set('Authorization', `Bearer ${u.token}`)
      .send({ countryCode: 'GB', phoneNumber: '+442071234567', paymentMethod: 'wallet' }).expect(400);
    expect(res.body.code).toBe('PRICE_NOT_SET');
  });

  it('order requires a verified email', async () => {
    const u = await makeUser(app, prisma, { verified: false, balanceCents: 10000 });
    const res = await http().post('/api/numbers/orders').set('Authorization', `Bearer ${u.token}`)
      .send({ countryCode: 'US', phoneNumber: '+15550001111', paymentMethod: 'wallet' }).expect(403);
    expect(res.body.code).toBe('EMAIL_NOT_VERIFIED');
  });

  it('wallet order with insufficient balance → 400 and order CANCELED, no charge', async () => {
    const u = await makeUser(app, prisma, { balanceCents: 100 });
    const res = await http().post('/api/numbers/orders').set('Authorization', `Bearer ${u.token}`)
      .send({ countryCode: 'US', phoneNumber: '+15550001111', paymentMethod: 'wallet' }).expect(400);
    expect(res.body.code).toBe('INSUFFICIENT_BALANCE');
    const orders = await prisma.numberOrder.findMany({ where: { userId: u.user.id } });
    expect(orders).toHaveLength(1);
    expect(orders[0].status).toBe('CANCELED');
    expect(await app.get(WalletService).balance(u.user.id)).toBe(100);
  });

  it('wallet order succeeds end-to-end with a working provider: ACTIVE number, subscription, invoice, one debit', async () => {
    installFakeProvider(app, 'TELNYX', fakeProvider('TELNYX'));
    const u = await makeUser(app, prisma, { balanceCents: 10000 });
    const res = await http().post('/api/numbers/orders').set('Authorization', `Bearer ${u.token}`)
      .send({ countryCode: 'US', phoneNumber: '+15550001111', paymentMethod: 'wallet', idempotencyKey: 'order-key-1' }).expect(201);
    expect(res.body.order.status).toBe('ACTIVE');
    expect(res.body.order.totalChargedCents).toBe(600); // 100 setup + 500 monthly

    const numbers = await prisma.customerNumber.findMany({ where: { userId: u.user.id } });
    expect(numbers).toHaveLength(1);
    expect(numbers[0].status).toBe('ACTIVE');
    expect(numbers[0].provider).toBe('TELNYX');
    const sub = await prisma.subscription.findFirst({ where: { userId: u.user.id } });
    expect(sub?.status).toBe('active');
    const invoices = await prisma.invoice.findMany({ where: { userId: u.user.id } });
    expect(invoices).toHaveLength(1);
    expect(invoices[0].amountCents).toBe(600);
    expect(await app.get(WalletService).balance(u.user.id)).toBe(9400);

    // Idempotent replay returns the same order without a second charge.
    const replay = await http().post('/api/numbers/orders').set('Authorization', `Bearer ${u.token}`)
      .send({ countryCode: 'US', phoneNumber: '+15550001111', paymentMethod: 'wallet', idempotencyKey: 'order-key-1' }).expect(201);
    expect(replay.body.order.id).toBe(res.body.order.id);
    expect(await app.get(WalletService).balance(u.user.id)).toBe(9400);
  });

  it('wallet order refunds automatically when provisioning fails at the provider', async () => {
    installFakeProvider(app, 'TELNYX', fakeProvider('TELNYX', { failOrder: true }));
    const u = await makeUser(app, prisma, { balanceCents: 5000 });
    const res = await http().post('/api/numbers/orders').set('Authorization', `Bearer ${u.token}`)
      .send({ countryCode: 'US', phoneNumber: '+15550002222', paymentMethod: 'wallet' }).expect(201);
    expect(res.body.order.status).toBe('REFUNDED');
    expect(res.body.order.failureReason).toBeTruthy();
    expect(await app.get(WalletService).balance(u.user.id)).toBe(5000);
    const entries = await prisma.ledgerEntry.findMany({ where: { userId: u.user.id }, orderBy: { createdAt: 'asc' } });
    expect(entries.map((e) => e.reason)).toEqual(['NUMBER_PURCHASE', 'NUMBER_REFUND']);
    const refunds = await prisma.refund.findMany({ where: { userId: u.user.id } });
    expect(refunds).toHaveLength(1);
    const numbers = await prisma.customerNumber.findMany({ where: { userId: u.user.id } });
    expect(numbers).toHaveLength(0);
  });

  it('card order without Stripe configured → 503 PAYMENTS_NOT_CONFIGURED and no order is created', async () => {
    const u = await makeUser(app, prisma, { balanceCents: 10000 });
    const res = await http().post('/api/numbers/orders').set('Authorization', `Bearer ${u.token}`)
      .send({ countryCode: 'US', phoneNumber: '+15550001111', paymentMethod: 'card' }).expect(503);
    expect(res.body.code).toBe('PAYMENTS_NOT_CONFIGURED');
    const orders = await prisma.numberOrder.findMany({ where: { userId: u.user.id } });
    expect(orders).toHaveLength(0);
  });

  it('inventory numbers provision without a live provider, and release returns them to inventory', async () => {
    const inv = await prisma.numberInventory.create({
      data: { provider: 'TWILIO', phoneNumber: '+15550003333', countryCode: 'US', type: 'local', smsEnabled: true, voiceEnabled: true, status: 'AVAILABLE', providerRef: 'PN_test_3333' },
    });
    const u = await makeUser(app, prisma, { balanceCents: 10000 });
    const res = await http().post('/api/numbers/orders').set('Authorization', `Bearer ${u.token}`)
      .send({ countryCode: 'US', inventoryId: inv.id, paymentMethod: 'wallet' }).expect(201);
    expect(res.body.order.status).toBe('ACTIVE');
    const number = await prisma.customerNumber.findFirstOrThrow({ where: { userId: u.user.id } });
    expect(number.provider).toBe('TWILIO');
    expect((await prisma.numberInventory.findUniqueOrThrow({ where: { id: inv.id } })).status).toBe('SOLD');

    const released = await http().post(`/api/numbers/${number.id}/release`).set('Authorization', `Bearer ${u.token}`).expect(201);
    expect(released.body.status).toBe('RELEASED');
    expect((await prisma.numberInventory.findUniqueOrThrow({ where: { id: inv.id } })).status).toBe('AVAILABLE');
    const sub = await prisma.subscription.findFirst({ where: { customerNumberId: number.id } });
    expect(sub?.status).toBe('canceled');
  });

  it('SMS send on an unconfigured provider stores the message as FAILED and returns 503', async () => {
    restoreRealProvider(app, 'TELNYX');
    const inv = await prisma.numberInventory.create({
      data: { provider: 'TELNYX', phoneNumber: '+15550004444', countryCode: 'US', type: 'local', smsEnabled: true, voiceEnabled: false, status: 'AVAILABLE' },
    });
    const u = await makeUser(app, prisma, { balanceCents: 10000 });
    await http().post('/api/numbers/orders').set('Authorization', `Bearer ${u.token}`)
      .send({ countryCode: 'US', inventoryId: inv.id, paymentMethod: 'wallet' }).expect(201);
    const number = await prisma.customerNumber.findFirstOrThrow({ where: { userId: u.user.id } });
    const res = await http().post('/api/messages/send').set('Authorization', `Bearer ${u.token}`)
      .send({ customerNumberId: number.id, to: '+15559998888', body: 'hello' }).expect(503);
    expect(res.body.code).toBe('PROVIDER_NOT_CONFIGURED');
    const stored = await prisma.message.findFirst({ where: { userId: u.user.id } });
    expect(stored?.status).toBe('FAILED');
    expect(stored?.errorCode).toBe('PROVIDER_NOT_CONFIGURED');
  });
});
