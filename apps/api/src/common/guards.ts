import { CanActivate, ExecutionContext, Injectable, UnauthorizedException, ForbiddenException, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import * as jwt from 'jsonwebtoken';

export const ROLES_KEY = 'numora_roles';
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);

// Staff roles can open the admin panel; customers cannot.
export const STAFF_ROLES = ['SUPPORT', 'FINANCE', 'SUPER_ADMIN'];

function bearer(req: any): string | null {
  const header = req.headers?.authorization || '';
  return header.startsWith('Bearer ') ? header.slice(7) : null;
}

/** Verifies the access JWT and attaches req.user = { id, email, roles }. */
@Injectable()
export class JwtGuard implements CanActivate {
  canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    const token = bearer(req);
    if (!token) throw new UnauthorizedException({ code: 'UNAUTHORIZED', message: 'Missing bearer token' });
    try {
      const p: any = jwt.verify(token, process.env.JWT_SECRET || '');
      if (p.kind !== 'access') throw new Error('wrong kind');
      req.user = { id: p.sub, email: p.email, roles: (p.roles as string[]) || [] };
      return true;
    } catch {
      throw new UnauthorizedException({ code: 'UNAUTHORIZED', message: 'Invalid token' });
    }
  }
}

/** Requires at least one of the roles named by @Roles(...) on the handler. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}
  canActivate(ctx: ExecutionContext) {
    const required = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (!required || required.length === 0) return true;
    const req = ctx.switchToHttp().getRequest();
    const roles: string[] = req.user?.roles || [];
    if (roles.some((r) => required.includes(r))) return true;
    throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Your role does not allow this action' });
  }
}
