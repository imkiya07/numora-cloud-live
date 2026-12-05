import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/prisma/prisma.service';
import { WalletService } from '../src/wallet/wallet.service';
import { createApp, makeUser } from './helpers';

describe('wallet ledger', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let wallet: WalletService;

  beforeAll(async () => {
    ({ app, prisma } = await createApp());
    wallet = app.get(WalletService);
  });
  afterAll(async () => { await app.close(); });

  it('credit and debit move the balance and record balanceAfterCents', async () => {
    const { user } = await makeUser(app, prisma);
    const c = await wallet.credit({ userId: user.id, amountCents: 1000, reason: 'TOPUP' });
    expect(c.balanceAfterCents).toBe(1000);
    const d = await wallet.debit({ userId: user.id, amountCents: 300, reason: 'SMS_CHARGE' });
    expect(d.balanceAfterCents).toBe(700);
    expect(await wallet.balance(user.id)).toBe(700);
  });

  it('is idempotent: the same idempotency key never double-applies', async () => {
    const { user } = await makeUser(app, prisma);
    const first = await wallet.credit({ userId: user.id, amountCents: 500, reason: 'TOPUP', idempotencyKey: 'topup:abc' });
    const second = await wallet.credit({ userId: user.id, amountCents: 500, reason: 'TOPUP', idempotencyKey: 'topup:abc' });
    expect(second.id).toBe(first.id);
    expect(await wallet.balance(user.id)).toBe(500);
    const entries = await prisma.ledgerEntry.findMany({ where: { userId: user.id } });
    expect(entries).toHaveLength(1);
  });

  it('rejects a debit beyond the balance and writes nothing', async () => {
    const { user } = await makeUser(app, prisma, { balanceCents: 100 });
    await expect(wallet.debit({ userId: user.id, amountCents: 101, reason: 'NUMBER_PURCHASE' }))
      .rejects.toMatchObject({ response: { code: 'INSUFFICIENT_BALANCE' } });
    expect(await wallet.balance(user.id)).toBe(100);
    const entries = await prisma.ledgerEntry.findMany({ where: { userId: user.id } });
    expect(entries).toHaveLength(0);
  });

  it('ledger is append-only in practice: balances always equal the signed sum of entries', async () => {
    const { user } = await makeUser(app, prisma);
    await wallet.credit({ userId: user.id, amountCents: 2000, reason: 'TOPUP' });
    await wallet.debit({ userId: user.id, amountCents: 450, reason: 'NUMBER_PURCHASE' });
    await wallet.credit({ userId: user.id, amountCents: 450, reason: 'NUMBER_REFUND' });
    const entries = await prisma.ledgerEntry.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'asc' } });
    const sum = entries.reduce((s, e) => s + (e.direction === 'CREDIT' ? e.amountCents : -e.amountCents), 0);
    expect(sum).toBe(await wallet.balance(user.id));
    expect(entries[entries.length - 1].balanceAfterCents).toBe(sum);
  });
});
