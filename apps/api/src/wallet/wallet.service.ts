import { HttpStatus, Injectable } from '@nestjs/common';
import { LedgerDirection, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ApiError } from '../common/errors';

export interface LedgerPost {
  userId: string;
  direction: LedgerDirection;
  amountCents: number; // always positive; direction carries the sign
  reason: string;
  referenceType?: string;
  referenceId?: string;
  idempotencyKey?: string;
  createdById?: string;
}

/**
 * Append-only wallet ledger. Every balance change is a LedgerEntry written in
 * the same transaction as the WalletAccount balance update, and every post
 * accepts an idempotency key: re-posting with the same key returns the
 * original entry and never double-applies. Entries are never updated or
 * deleted anywhere in the codebase.
 */
@Injectable()
export class WalletService {
  constructor(private prisma: PrismaService) {}

  async ensureWallet(userId: string) {
    return this.prisma.walletAccount.upsert({
      where: { userId },
      create: { userId, balanceCents: 0 },
      update: {},
    });
  }

  async balance(userId: string): Promise<number> {
    const w = await this.prisma.walletAccount.findUnique({ where: { userId } });
    return w?.balanceCents ?? 0;
  }

  async post(entry: LedgerPost, tx?: Prisma.TransactionClient) {
    const run = async (db: Prisma.TransactionClient) => {
      if (entry.idempotencyKey) {
        const existing = await db.ledgerEntry.findUnique({ where: { idempotencyKey: entry.idempotencyKey } });
        if (existing) return existing;
      }
      const wallet = await db.walletAccount.upsert({
        where: { userId: entry.userId },
        create: { userId: entry.userId, balanceCents: 0 },
        update: {},
      });
      const delta = entry.direction === LedgerDirection.CREDIT ? entry.amountCents : -entry.amountCents;
      const balanceAfter = wallet.balanceCents + delta;
      if (balanceAfter < 0) {
        throw new ApiError(HttpStatus.BAD_REQUEST, 'INSUFFICIENT_BALANCE', 'Insufficient wallet balance for this operation.');
      }
      await db.walletAccount.update({ where: { id: wallet.id }, data: { balanceCents: balanceAfter } });
      return db.ledgerEntry.create({
        data: {
          walletId: wallet.id,
          userId: entry.userId,
          direction: entry.direction,
          amountCents: entry.amountCents,
          balanceAfterCents: balanceAfter,
          reason: entry.reason,
          referenceType: entry.referenceType,
          referenceId: entry.referenceId,
          idempotencyKey: entry.idempotencyKey,
          createdById: entry.createdById,
        },
      });
    };
    return tx ? run(tx) : this.prisma.$transaction(run);
  }

  async credit(entry: Omit<LedgerPost, 'direction'>, tx?: Prisma.TransactionClient) {
    return this.post({ ...entry, direction: LedgerDirection.CREDIT }, tx);
  }

  async debit(entry: Omit<LedgerPost, 'direction'>, tx?: Prisma.TransactionClient) {
    return this.post({ ...entry, direction: LedgerDirection.DEBIT }, tx);
  }
}
