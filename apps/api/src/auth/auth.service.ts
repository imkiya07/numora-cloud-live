import { HttpStatus, Injectable } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import * as jwt from 'jsonwebtoken';
import { PrismaService } from '../prisma/prisma.service';
import { MailerService } from '../mailer/mailer.service';
import { ApiError } from '../common/errors';

const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
const ACCESS_TTL = '1h';
const REFRESH_TTL_MS = 30 * 24 * 3600 * 1000;

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  roles: string[];
  status: string;
  createdAt: Date;
}

@Injectable()
export class AuthService {
  constructor(private prisma: PrismaService, private mailer: MailerService) {}

  toPublic(user: any, roles: string[]): PublicUser {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: !!user.emailVerifiedAt,
      roles,
      status: user.status,
      createdAt: user.createdAt,
    };
  }

  async rolesOf(userId: string): Promise<string[]> {
    const rows = await this.prisma.userRole.findMany({ where: { userId }, include: { role: true } });
    return rows.map((r) => r.role.name);
  }

  async assignRole(userId: string, roleName: 'CUSTOMER' | 'SUPPORT' | 'FINANCE' | 'SUPER_ADMIN') {
    const role = await this.prisma.role.findUnique({ where: { name: roleName } });
    if (!role) throw new Error(`role ${roleName} not seeded`);
    await this.prisma.userRole.upsert({
      where: { userId_roleId: { userId, roleId: role.id } },
      create: { userId, roleId: role.id },
      update: {},
    });
  }

  signAccess(user: { id: string; email: string }, roles: string[]): string {
    return jwt.sign({ kind: 'access', email: user.email, roles }, process.env.JWT_SECRET || '', { subject: user.id, expiresIn: ACCESS_TTL });
  }

  async createSession(userId: string, userAgent?: string, ip?: string) {
    const raw = crypto.randomBytes(48).toString('base64url');
    const session = await this.prisma.session.create({
      data: { userId, refreshTokenHash: sha256(raw), userAgent, ip, expiresAt: new Date(Date.now() + REFRESH_TTL_MS) },
    });
    return { refreshToken: raw, sessionId: session.id };
  }

  async tokenResponse(user: any, userAgent?: string, ip?: string) {
    const roles = await this.rolesOf(user.id);
    const { refreshToken } = await this.createSession(user.id, userAgent, ip);
    return { token: this.signAccess(user, roles), refreshToken, user: this.toPublic(user, roles) };
  }

  async register(name: string, email: string, password: string, userAgent?: string, ip?: string) {
    email = email.toLowerCase().trim();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new ApiError(HttpStatus.CONFLICT, 'EMAIL_TAKEN', 'An account with this email already exists.');
    const user = await this.prisma.user.create({
      data: { name, email, passwordHash: await bcrypt.hash(password, 10) },
    });
    await this.assignRole(user.id, 'CUSTOMER');
    await this.prisma.walletAccount.create({ data: { userId: user.id, balanceCents: 0 } });
    await this.issueToken(user.id, 'EMAIL_VERIFY');
    return this.tokenResponse(user, userAgent, ip);
  }

  /** Creates a hashed one-time token and emails the raw value (no-op mailer when unconfigured). Returns the raw token for internal/test use. */
  async issueToken(userId: string, purpose: 'EMAIL_VERIFY' | 'PASSWORD_RESET'): Promise<string> {
    const raw = crypto.randomBytes(32).toString('base64url');
    const ttlMs = purpose === 'EMAIL_VERIFY' ? 24 * 3600 * 1000 : 3600 * 1000;
    await this.prisma.verificationToken.create({
      data: { userId, purpose, tokenHash: sha256(raw), expiresAt: new Date(Date.now() + ttlMs) },
    });
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (user) {
      const web = (process.env.WEB_ORIGIN || 'http://localhost:3000').replace(/\/$/, '');
      if (purpose === 'EMAIL_VERIFY') {
        await this.mailer.send(user.email, 'Verify your Numora Cloud email', `Welcome to Numora Cloud.\n\nVerify your email address: ${web}/verify-email?token=${raw}\n\nThis link expires in 24 hours.`);
      } else {
        await this.mailer.send(user.email, 'Reset your Numora Cloud password', `Reset your password: ${web}/reset-password?token=${raw}\n\nThis link expires in 1 hour. If you did not request this, ignore this email.`);
      }
    }
    return raw;
  }

  async verifyEmail(rawToken: string) {
    const row = await this.prisma.verificationToken.findFirst({
      where: { tokenHash: sha256(rawToken), purpose: 'EMAIL_VERIFY', usedAt: null, expiresAt: { gt: new Date() } },
    });
    if (!row) throw new ApiError(HttpStatus.BAD_REQUEST, 'INVALID_TOKEN', 'This verification link is invalid or has expired.');
    await this.prisma.verificationToken.update({ where: { id: row.id }, data: { usedAt: new Date() } });
    await this.prisma.user.update({ where: { id: row.userId }, data: { emailVerifiedAt: new Date() } });
    return { ok: true };
  }

  async login(email: string, password: string, userAgent?: string, ip?: string) {
    email = email.toLowerCase().trim();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new ApiError(HttpStatus.UNAUTHORIZED, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }
    if (user.status === 'SUSPENDED') throw new ApiError(HttpStatus.FORBIDDEN, 'ACCOUNT_SUSPENDED', 'This account has been suspended.');
    return this.tokenResponse(user, userAgent, ip);
  }

  async refresh(refreshToken: string, userAgent?: string, ip?: string) {
    const row = await this.prisma.session.findFirst({
      where: { refreshTokenHash: sha256(refreshToken), revokedAt: null, expiresAt: { gt: new Date() } },
    });
    if (!row) throw new ApiError(HttpStatus.UNAUTHORIZED, 'INVALID_REFRESH', 'This session is no longer valid. Please sign in again.');
    // Rotate: revoke the presented session, issue a fresh one.
    await this.prisma.session.update({ where: { id: row.id }, data: { revokedAt: new Date() } });
    const user = await this.prisma.user.findUnique({ where: { id: row.userId } });
    if (!user || user.status === 'SUSPENDED') throw new ApiError(HttpStatus.UNAUTHORIZED, 'INVALID_REFRESH', 'This session is no longer valid. Please sign in again.');
    return this.tokenResponse(user, userAgent, ip);
  }

  async logout(refreshToken: string) {
    await this.prisma.session.updateMany({
      where: { refreshTokenHash: sha256(refreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { ok: true };
  }

  async forgotPassword(email: string) {
    const user = await this.prisma.user.findUnique({ where: { email: email.toLowerCase().trim() } });
    // Always succeed silently (no user enumeration). The token is only ever
    // delivered by email; without a configured mailer nothing is sent.
    if (user) await this.issueToken(user.id, 'PASSWORD_RESET');
    return { ok: true };
  }

  async resetPassword(rawToken: string, password: string) {
    const row = await this.prisma.verificationToken.findFirst({
      where: { tokenHash: sha256(rawToken), purpose: 'PASSWORD_RESET', usedAt: null, expiresAt: { gt: new Date() } },
    });
    if (!row) throw new ApiError(HttpStatus.BAD_REQUEST, 'INVALID_TOKEN', 'This reset link is invalid or has expired.');
    await this.prisma.verificationToken.update({ where: { id: row.id }, data: { usedAt: new Date() } });
    await this.prisma.user.update({ where: { id: row.userId }, data: { passwordHash: await bcrypt.hash(password, 10) } });
    await this.prisma.session.updateMany({ where: { userId: row.userId, revokedAt: null }, data: { revokedAt: new Date() } });
    return { ok: true };
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
      throw new ApiError(HttpStatus.BAD_REQUEST, 'INVALID_CREDENTIALS', 'Current password is incorrect.');
    }
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash: await bcrypt.hash(newPassword, 10) } });
    return { ok: true };
  }
}
