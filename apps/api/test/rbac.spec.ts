import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp, makeUser } from './helpers';

describe('rbac + admin', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => { ({ app, prisma } = await createApp()); });
  afterAll(async () => { await app.close(); });

  it('first-run setup creates the SUPER_ADMIN and then closes', async () => {
    // createApp truncates all users, so setup must be open.
    const state = await http().get('/api/admin/auth/state').expect(200);
    expect(state.body.setupRequired).toBe(true);
    const res = await http().post('/api/admin/auth/setup').send({ name: 'Owner', email: 'owner@example.com', password: 'password123' }).expect(201);
    expect(res.body.user.roles).toContain('SUPER_ADMIN');
    const state2 = await http().get('/api/admin/auth/state').expect(200);
    expect(state2.body.setupRequired).toBe(false);
    await http().post('/api/admin/auth/setup').send({ name: 'Second', email: 'second@example.com', password: 'password123' }).expect(403);
  });

  it('admin routes reject anonymous and customer callers', async () => {
    await http().get('/api/admin/stats').expect(401);
    const customer = await makeUser(app, prisma);
    await http().get('/api/admin/stats').set('Authorization', `Bearer ${customer.token}`).expect(403);
    await http().get('/api/admin/users').set('Authorization', `Bearer ${customer.token}`).expect(403);
  });

  it('SUPER_ADMIN can read stats with real counts and change pricing + provider', async () => {
    const admin = await makeUser(app, prisma, { roles: ['SUPER_ADMIN'] });
    const stats = await http().get('/api/admin/stats').set('Authorization', `Bearer ${admin.token}`).expect(200);
    expect(stats.body.users).toBeGreaterThanOrEqual(3);
    expect(stats.body.activeNumbers).toBe(0);
    expect(stats.body.revenueCents).toBe(0);

    const priced = await http().put('/api/admin/pricing/countries/GB')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ monthlyPriceCents: 700, setupFeeCents: 0, smsOutboundCents: 3, smsInboundCents: 1, voicePerMinuteCents: 4 })
      .expect(200);
    expect(priced.body.monthlyPriceCents).toBe(700);

    const providers = await http().get('/api/admin/providers').set('Authorization', `Bearer ${admin.token}`).expect(200);
    expect(providers.body.map((p: any) => p.provider).sort()).toEqual(['TELNYX', 'TWILIO']);
    expect(providers.body.find((p: any) => p.provider === 'TELNYX').isDefault).toBe(true);
    expect(providers.body.every((p: any) => p.configured === false)).toBe(true);

    const switched = await http().post('/api/admin/providers/TWILIO/activate').set('Authorization', `Bearer ${admin.token}`).expect(201);
    expect(switched.body.find((p: any) => p.provider === 'TWILIO').isDefault).toBe(true);
    expect(switched.body.find((p: any) => p.provider === 'TELNYX').isDefault).toBe(false);

    const audit = await http().get('/api/admin/audit-logs').set('Authorization', `Bearer ${admin.token}`).expect(200);
    expect(audit.body.some((a: any) => a.action === 'provider.activate')).toBe(true);
    expect(audit.body.some((a: any) => a.action === 'pricing.country')).toBe(true);
  });

  it('SUPPORT is read-only: can read users, cannot price, adjust wallets, or activate providers', async () => {
    const support = await makeUser(app, prisma, { roles: ['SUPPORT'] });
    const customer = await makeUser(app, prisma);
    await http().get('/api/admin/users').set('Authorization', `Bearer ${support.token}`).expect(200);
    await http().get('/api/admin/orders').set('Authorization', `Bearer ${support.token}`).expect(200);
    await http().put('/api/admin/pricing/countries/US').set('Authorization', `Bearer ${support.token}`).send({ monthlyPriceCents: 1 }).expect(403);
    await http().post(`/api/admin/users/${customer.user.id}/wallet/adjust`).set('Authorization', `Bearer ${support.token}`).send({ amountCents: 100, reason: 'test' }).expect(403);
    await http().post('/api/admin/providers/TELNYX/activate').set('Authorization', `Bearer ${support.token}`).expect(403);
    await http().put('/api/admin/settings').set('Authorization', `Bearer ${support.token}`).send({ brandName: 'Hax' }).expect(403);
  });

  it('FINANCE can adjust wallets and refund, but cannot change pricing or settings', async () => {
    const finance = await makeUser(app, prisma, { roles: ['FINANCE'] });
    const customer = await makeUser(app, prisma);
    const adj = await http().post(`/api/admin/users/${customer.user.id}/wallet/adjust`)
      .set('Authorization', `Bearer ${finance.token}`)
      .send({ amountCents: 2500, reason: 'manual top-up per ticket #1' })
      .expect(201);
    expect(adj.body.reason).toBe('ADMIN_ADJUSTMENT');
    expect(adj.body.balanceAfterCents).toBe(2500);
    await http().put('/api/admin/pricing/countries/US').set('Authorization', `Bearer ${finance.token}`).send({ monthlyPriceCents: 1 }).expect(403);
    await http().put('/api/admin/settings').set('Authorization', `Bearer ${finance.token}`).send({ brandName: 'Hax' }).expect(403);
    await http().get('/api/admin/ledger').set('Authorization', `Bearer ${finance.token}`).expect(200);
  });

  it('admin settings expose configuration booleans only, never secret values', async () => {
    const admin = await makeUser(app, prisma, { roles: ['SUPER_ADMIN'] });
    const res = await http().get('/api/admin/settings').set('Authorization', `Bearer ${admin.token}`).expect(200);
    expect(res.body.stripeConfigured).toBe(false);
    expect(res.body.mailerConfigured).toBe(false);
    expect(JSON.stringify(res.body)).not.toMatch(/sk_live|sk_test|KEY[A-Z0-9]{8}/);
  });
});
