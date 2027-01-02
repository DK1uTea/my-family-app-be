import { Reflector } from '@nestjs/core';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import { describe, expect, it, vi } from 'vitest';
import type { Session } from '@app/contracts';
import {
  AccessPolicyGuard, JwtAuthGuard, PermissionKey, Public, RequirePermissions, RequireRoles, UserRole,
  type AuthenticatedRequest, type CoreReadClient,
} from '@app/core';
import { TenantsController } from '../apps/api/src/modules/core-gateway/tenants.controller';

const permissions = PermissionKey.EventTimeline;
const actor: Session = {
  userId: 'user', email: 'user@example.test', roleKey: UserRole.ADMIN, tenantId: 'family',
  permissionKeys: [permissions.Read], expiresAtMs: Date.now() + 60000,
};
const reflector = new Reflector();

@RequireRoles(UserRole.ADMIN)
class ProtectedController {
  @RequirePermissions(permissions.Create, permissions.Edit)
  write() {}

  @Public()
  publicRoute() {}
}

@Public()
class PublicController {
  read() {}
}

function setup(session?: Session) {
  const authenticate = vi.fn<CoreReadClient['authenticate']>().mockResolvedValue(session);
  const auth = new JwtAuthGuard(reflector, { authenticate } as unknown as CoreReadClient);
  return { auth, authenticate };
}

const invalidSession = {
  status: 401, response: expect.objectContaining({ error_code: 'AUTH_SESSION_INVALID' }),
};
const insufficientPermission = {
  status: 403, response: expect.objectContaining({ error_code: 'AUTH_INSUFFICIENT_PERMISSION' }),
};

describe('JwtAuthGuard', () => {
  it.each([
    [ProtectedController, ProtectedController.prototype.publicRoute],
    [PublicController, PublicController.prototype.read],
  ])('skips authentication on a public route', async (controller, handler) => {
    const { auth, authenticate } = setup();
    const context = new ExecutionContextHost([{ headers: {} }], controller, handler);
    await expect(auth.canActivate(context)).resolves.toBe(true);
    expect(authenticate).not.toHaveBeenCalled();
  });

  it.each([
    [undefined, 'Bearer bearer-token', 'bearer-token'],
    ['cookie-token', 'Bearer bearer-token', 'cookie-token'],
    ['cookie-token', undefined, 'cookie-token'],
  ])('authenticates the selected credential and attaches its session', async (cookie, authorization, token) => {
    const { auth, authenticate } = setup(actor);
    const request: Pick<AuthenticatedRequest, 'headers' | 'cookies' | 'currentSession'> = {
      headers: { authorization }, cookies: { accessToken: cookie },
    };
    const context = new ExecutionContextHost([request], ProtectedController, ProtectedController.prototype.write);
    await expect(auth.canActivate(context)).resolves.toBe(true);
    expect(authenticate).toHaveBeenCalledExactlyOnceWith(token);
    expect(request.currentSession).toEqual({ actor, token });
  });

  it.each([undefined, 'Basic token', 'Bearer '])('returns 401 without a token (%s)', async (authorization) => {
    const { auth, authenticate } = setup();
    const context = new ExecutionContextHost([{ headers: { authorization } }], ProtectedController, ProtectedController.prototype.write);
    await expect(auth.canActivate(context)).rejects.toMatchObject(invalidSession);
    expect(authenticate).not.toHaveBeenCalled();
  });

  it('rejects an invalid cookie without falling back to a Bearer credential', async () => {
    const { auth, authenticate } = setup();
    const request = { headers: { authorization: 'Bearer bearer-token' }, cookies: { accessToken: 'invalid-cookie' } };
    const context = new ExecutionContextHost([request], ProtectedController, ProtectedController.prototype.write);
    await expect(auth.canActivate(context)).rejects.toMatchObject(invalidSession);
    expect(authenticate).toHaveBeenCalledExactlyOnceWith('invalid-cookie');
    expect(request).not.toHaveProperty('currentSession');
  });
});

describe('AccessPolicyGuard', () => {
  const guard = new AccessPolicyGuard(reflector);

  function check(sessionActor?: Session) {
    const request = { currentSession: sessionActor && { actor: sessionActor, token: 'token' } };
    const context = new ExecutionContextHost([request], ProtectedController, ProtectedController.prototype.write);
    return guard.canActivate(context);
  }

  it.each([
    [ProtectedController, ProtectedController.prototype.publicRoute],
    [PublicController, PublicController.prototype.read],
  ])('allows a public route without a session', (controller, handler) => {
    expect(guard.canActivate(new ExecutionContextHost([{}], controller, handler))).toBe(true);
  });

  it('returns 401 on a protected route without a session', () => {
    expect(() => check()).toThrow(expect.objectContaining(invalidSession));
  });

  it('requires the role even with wildcard permissions', () => {
    expect(() => check({ ...actor, roleKey: UserRole.CHILD, permissionKeys: ['*'] }))
      .toThrow(expect.objectContaining(insufficientPermission));
  });

  it('requires an allowed permission even with the correct role', () => {
    expect(() => check(actor)).toThrow(expect.objectContaining(insufficientPermission));
  });

  it.each([permissions.Create, permissions.Edit, '*'])('accepts the correct role with %s', (permission) => {
    expect(check({ ...actor, permissionKeys: [permission] })).toBe(true);
  });

  it.each([
    ['list', PermissionKey.TenantManagement.Read],
    ['create', PermissionKey.TenantManagement.Create],
    ['update', PermissionKey.TenantManagement.Edit],
    ['activate', PermissionKey.TenantManagement.Status],
    ['deactivate', PermissionKey.TenantManagement.Status],
  ] as const)('enforces both super-admin role and the tenant permission on %s', (handler, permission) => {
    const checkTenant = (roleKey: string, permissionKeys: string[]) => guard.canActivate(new ExecutionContextHost(
      [{ currentSession: { actor: { ...actor, roleKey, permissionKeys }, token: 'token' } }],
      TenantsController,
      TenantsController.prototype[handler],
    ));
    expect(() => checkTenant(UserRole.ADMIN, [permission])).toThrow(expect.objectContaining(insufficientPermission));
    expect(() => checkTenant(UserRole.SUPER_ADMIN, [])).toThrow(expect.objectContaining(insufficientPermission));
    expect(checkTenant(UserRole.SUPER_ADMIN, [permission])).toBe(true);
  });
});
