import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  PUBLIC_ROUTE, REQUIRED_PERMISSIONS, REQUIRED_ROLES, type AuthenticatedRequest,
} from './access.decorators';
import { CoreReadClient } from './core-read.client';
import { hasPermission } from './permissions';
import { ApiError } from '../http/api-error';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly core: CoreReadClient) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE, [context.getHandler(), context.getClass()])) return true;
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization;
    const cookie: unknown = request.cookies?.accessToken;
    const token = typeof cookie === 'string' ? cookie :
      authorization?.startsWith('Bearer ') ? authorization.slice(7) : undefined;
    if (!token) throw new ApiError(401, 'AUTH_SESSION_INVALID');
    const actor = await this.core.authenticate(token);
    if (!actor) throw new ApiError(401, 'AUTH_SESSION_INVALID');
    request.currentSession = { actor, token };
    return true;
  }
}

@Injectable()
export class AccessPolicyGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE, targets)) return true;
    const roles = this.reflector.getAllAndOverride<string[]>(REQUIRED_ROLES, targets);
    const permissions = this.reflector.getAllAndOverride<string[]>(REQUIRED_PERMISSIONS, targets);
    const actor = context.switchToHttp().getRequest<AuthenticatedRequest>().currentSession?.actor;
    if (!actor) throw new ApiError(401, 'AUTH_SESSION_INVALID');
    if (roles?.length && !roles.includes(actor.roleKey)) throw new ApiError(403, 'AUTH_INSUFFICIENT_PERMISSION');
    if (permissions?.length && !permissions.some((key) => hasPermission(actor.permissionKeys, key))) {
      throw new ApiError(403, 'AUTH_INSUFFICIENT_PERMISSION');
    }
    return true;
  }
}
