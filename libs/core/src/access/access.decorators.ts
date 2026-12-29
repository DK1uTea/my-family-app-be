import { createParamDecorator, SetMetadata, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { Session } from '@app/contracts';

export const PUBLIC_ROUTE = Symbol('PUBLIC_ROUTE');
export const REQUIRED_ROLES = Symbol('REQUIRED_ROLES');
export const REQUIRED_PERMISSIONS = Symbol('REQUIRED_PERMISSIONS');

export type CurrentSession = { actor: Session; token: string };
export type AuthenticatedRequest = Request & { currentSession?: CurrentSession };
export const Public = () => SetMetadata(PUBLIC_ROUTE, true);
export const RequireRoles = (...roles: string[]) => SetMetadata(REQUIRED_ROLES, roles);
export const RequirePermissions = (...permissions: string[]) => SetMetadata(REQUIRED_PERMISSIONS, permissions);
export const CurrentUser = createParamDecorator(
  (_: unknown, context: ExecutionContext): CurrentSession =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().currentSession!,
);
