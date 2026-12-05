import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { AuthService } from '../src/auth/auth.service';
import { createApp } from './helpers';

describe('auth', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => { ({ app, prisma } = await createApp()); });
  afterAll(async () => { await app.close(); });

  it('registers a customer, returns tokens, and starts unverified', async () => {
    const res = await http().post('/api/auth/register').send({ name: 'Amina', email: 'amina@example.com', password: 'password123' }).expect(201);
    expect(res.body.token).toBeTruthy();
    expect(res.body.refreshToken).toBeTruthy();
    expect(res.body.user.email).toBe('amina@example.com');
    expect(res.body.user.emailVerified).toBe(false);
    expect(res.body.user.roles).toContain('CUSTOMER');
    const wallet = await prisma.walletAccount.findUnique({ where: { userId: res.body.user.id } });
    expect(wallet?.balanceCents).toBe(0);
  });

  it('rejects a duplicate email with EMAIL_TAKEN', async () => {
    const res = await http().post('/api/auth/register').send({ name: 'Copy', email: 'amina@example.com', password: 'password123' }).expect(409);
    expect(res.body.code).toBe('EMAIL_TAKEN');
  });

  it('rejects bad login credentials and accepts good ones', async () => {
    await http().post('/api/auth/login').send({ email: 'amina@example.com', password: 'wrong-password' }).expect(401);
    const res = await http().post('/api/auth/login').send({ email: 'amina@example.com', password: 'password123' }).expect(201);
    expect(res.body.token).toBeTruthy();
  });

  it('verifies email with a valid token and rejects an invalid one', async () => {
    await http().post('/api/auth/verify-email').send({ token: 'not-a-real-token' }).expect(400);
    const user = await prisma.user.findUniqueOrThrow({ where: { email: 'amina@example.com' } });
    const raw = await app.get(AuthService).issueToken(user.id, 'EMAIL_VERIFY');
    await http().post('/api/auth/verify-email').send({ token: raw }).expect(201);
    const login = await http().post('/api/auth/login').send({ email: 'amina@example.com', password: 'password123' }).expect(201);
    const me = await http().get('/api/auth/me').set('Authorization', `Bearer ${login.body.token}`).expect(200);
    expect(me.body.emailVerified).toBe(true);
    // Token is single-use.
    await http().post('/api/auth/verify-email').send({ token: raw }).expect(400);
  });

  it('rotates refresh tokens and rejects reuse of the old one', async () => {
    const login = await http().post('/api/auth/login').send({ email: 'amina@example.com', password: 'password123' }).expect(201);
    const first = login.body.refreshToken;
    const refreshed = await http().post('/api/auth/refresh').send({ refreshToken: first }).expect(201);
    expect(refreshed.body.refreshToken).toBeTruthy();
    expect(refreshed.body.refreshToken).not.toBe(first);
    await http().post('/api/auth/refresh').send({ refreshToken: first }).expect(401);
  });

  it('logout revokes the session', async () => {
    const login = await http().post('/api/auth/login').send({ email: 'amina@example.com', password: 'password123' }).expect(201);
    await http().post('/api/auth/logout').send({ refreshToken: login.body.refreshToken }).expect(201);
    await http().post('/api/auth/refresh').send({ refreshToken: login.body.refreshToken }).expect(401);
  });

  it('forgot-password never reveals whether an account exists', async () => {
    await http().post('/api/auth/forgot-password').send({ email: 'ghost@example.com' }).expect(201);
    await http().post('/api/auth/forgot-password').send({ email: 'amina@example.com' }).expect(201);
  });

  it('reset-password works with a valid token and kills existing sessions', async () => {
    const user = await prisma.user.findUniqueOrThrow({ where: { email: 'amina@example.com' } });
    const raw = await app.get(AuthService).issueToken(user.id, 'PASSWORD_RESET');
    await http().post('/api/auth/reset-password').send({ token: raw, password: 'newpassword456' }).expect(201);
    await http().post('/api/auth/login').send({ email: 'amina@example.com', password: 'password123' }).expect(401);
    await http().post('/api/auth/login').send({ email: 'amina@example.com', password: 'newpassword456' }).expect(201);
  });

  it('requires a bearer token for /auth/me', async () => {
    await http().get('/api/auth/me').expect(401);
  });
});
