import type { ExecutionContext } from '@nestjs/common';
import { HEADERS_METADATA, MODULE_METADATA, ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import { describe, expect, it, vi } from 'vitest';
import {
  AccessPolicyGuard, JwtAuthGuard, PermissionKey, PUBLIC_ROUTE, REQUIRED_PERMISSIONS, UserRole,
  type AuthenticatedRequest, type CoreReadClient, type CurrentSession,
} from '@app/core';
import type { StorageService } from '@app/third-party/storage.service';
import { CompatAuthController } from '../apps/api/src/modules/core-gateway/compat-auth.controller';
import type { CoreWriteClient } from '../apps/api/src/modules/core-gateway/core-write.client';
import { StorageModule } from '../apps/api/src/modules/storage/storage.module';

type StorageController = new (storage: StorageService) => {
  uploadUrl(current: CurrentSession, input: { filename: string }): ReturnType<StorageService['presignUpload']>;
};

const [StorageController] = Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, StorageModule) as StorageController[];
const reflector = new Reflector();
const upload = PermissionKey.EventTimeline.Upload;
const current: CurrentSession = {
  token: 'token',
  actor: {
    userId: 'user', email: 'user@example.test', roleKey: UserRole.ADULT, tenantId: 'family',
    permissionKeys: [upload], expiresAtMs: Date.now() + 60000,
  },
};

describe('StorageController', () => {
  const signed = { key: 'uploads/family/photo.jpg', presignedUrl: 'https://example.test/signed', cdnUrl: null };

  function setup() {
    const presignUpload = vi.fn<StorageService['presignUpload']>().mockResolvedValue(signed);
    return { controller: new StorageController({ presignUpload } as unknown as StorageService), presignUpload };
  }

  it('requires upload permission and rejects the child role with read-only permissions', () => {
    const handler = StorageController.prototype.uploadUrl;
    expect(reflector.get(REQUIRED_PERMISSIONS, handler)).toEqual([upload]);
    const actor = { ...current.actor, roleKey: UserRole.CHILD, permissionKeys: [PermissionKey.EventTimeline.Read] };
    const context = new ExecutionContextHost([{ currentSession: { ...current, actor } }], StorageController, handler);
    expect(() => new AccessPolicyGuard(reflector).canActivate(context)).toThrow(expect.objectContaining({
      status: 403, response: expect.objectContaining({ error_code: 'AUTH_INSUFFICIENT_PERMISSION' }),
    }));
  });

  it('rejects an unscoped super-admin session before presigning', () => {
    const { controller, presignUpload } = setup();
    const actor = { ...current.actor, roleKey: UserRole.SUPER_ADMIN, tenantId: undefined, permissionKeys: ['*'] };
    expect(() => controller.uploadUrl({ ...current, actor }, { filename: 'photo.jpg' })).toThrow(expect.objectContaining({
      status: 403, response: expect.objectContaining({ error_code: 'STORAGE_TENANT_REQUIRED' }),
    }));
    expect(presignUpload).not.toHaveBeenCalled();
  });

  it('presigns using the tenant scope', async () => {
    const { controller, presignUpload } = setup();
    await expect(controller.uploadUrl(current, { filename: 'photo.jpg' })).resolves.toEqual(signed);
    expect(presignUpload).toHaveBeenCalledExactlyOnceWith('photo.jpg', 'family');
  });
});

describe('CompatAuthController', () => {
  const handler = CompatAuthController.prototype.socketToken;

  it('keeps only the four compatibility handlers public and disables socket-token caching', () => {
    expect(reflector.get(PUBLIC_ROUTE, CompatAuthController)).toBeUndefined();
    expect(reflector.get(PUBLIC_ROUTE, handler)).toBeUndefined();
    for (const route of ['clear', 'verifyInvite', 'acceptInvite', 'registrationToken'] as const) {
      expect(reflector.get(PUBLIC_ROUTE, CompatAuthController.prototype[route])).toBe(true);
    }
    expect(Reflect.getMetadata(HEADERS_METADATA, handler)).toContainEqual({ name: 'Cache-Control', value: 'no-store' });
  });

  it('authenticates the socket-token request and injects its validated session', async () => {
    const args = Reflect.getMetadata(ROUTE_ARGS_METADATA, CompatAuthController, 'socketToken') as Record<string, {
      index: number;
      factory: (data: unknown, context: ExecutionContext) => CurrentSession;
    }>;
    const [param] = Object.values(args);
    expect(param).toMatchObject({ index: 0, factory: expect.any(Function) });

    const request: Pick<AuthenticatedRequest, 'headers' | 'cookies' | 'currentSession'> = {
      headers: {}, cookies: { accessToken: 'bad-cookie' },
    };
    const context = new ExecutionContextHost([request], CompatAuthController, handler);
    const authenticate = vi.fn<CoreReadClient['authenticate']>().mockResolvedValueOnce(undefined).mockResolvedValueOnce(current.actor);
    const guard = new JwtAuthGuard(reflector, { authenticate } as unknown as CoreReadClient);
    await expect(guard.canActivate(context)).rejects.toMatchObject({ status: 401 });

    request.cookies = {};
    request.headers.authorization = `Bearer ${current.token}`;
    await expect(guard.canActivate(context)).resolves.toBe(true);
    const session = param.factory(undefined, context);
    expect(session).toEqual(current);
    const controller = new CompatAuthController({} as CoreWriteClient);
    expect(controller.socketToken(session)).toEqual({ status: 200, data: { token: current.token } });
  });
});
