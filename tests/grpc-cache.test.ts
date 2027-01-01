import { Metadata, status } from '@grpc/grpc-js';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { grpcError, invokeCore, readGrpcError, type CoreAuthRpc, type Session } from '@app/contracts';
import { CoreReadClient } from '@app/core/access/core-read.client';
import type { CoreTransport } from '@app/core/access/core-transport';
import { TtlCache } from '@app/core/access/ttl-cache';
import { fromGrpcError, ApiError } from '@app/core/http/api-error';
import type { Env } from '@app/core/env';
import { CoreWriteClient } from '../apps/api/src/modules/core-gateway/core-write.client';

describe('gRPC transport', () => {
  it('sets a bounded deadline and passes access credentials in metadata', async () => {
    const method = vi.fn().mockReturnValue(of({ items: [] }));
    const before = Date.now();
    await expect(invokeCore(method, { tenantId: 'family' }, 5000, 'access-token')).resolves.toEqual({ items: [] });
    const [input, metadata, options] = method.mock.calls[0];
    expect(input).toEqual({ tenantId: 'family' });
    expect(metadata).toBeInstanceOf(Metadata);
    expect(metadata.get('authorization')).toEqual(['Bearer access-token']);
    expect(options.deadline).toBeGreaterThanOrEqual(before + 5000);
    expect(options.deadline).toBeLessThanOrEqual(Date.now() + 5000);
  });

  it('preserves FE error keys and lockout details, and normalizes transport errors', () => {
    const grpc = grpcError(401, 'AUTH.LOGIN.ACCOUNT_LOCKED', { loginBlockDuration: 900 });
    expect(grpc.code).toBe(status.UNAUTHENTICATED);
    const http = fromGrpcError(grpc) as ApiError;
    expect(http.getStatus()).toBe(401);
    expect(http.getResponse()).toEqual({
      status: 401, message: 'AUTH.LOGIN.ACCOUNT_LOCKED', error_code: 'AUTH.LOGIN.ACCOUNT_LOCKED', loginBlockDuration: 900,
    });
    expect(readGrpcError({ code: status.DEADLINE_EXCEEDED })).toMatchObject({ status: 504, key: 'CORE_TIMEOUT' });
    expect(readGrpcError({ code: status.UNAVAILABLE })).toMatchObject({ status: 503, key: 'CORE_UNAVAILABLE' });
  });
});

describe('Core read cache', () => {
  it('coalesces reads and invalidates them after a Core mutation', async () => {
    const token = 'access-token';
    const listParticipantsByTenant = vi.fn().mockReturnValue(of({ items: [] }));
    const changeRole = vi.fn().mockReturnValue(of({}));
    const transport = {
      users: { listParticipantsByTenant, changeRole },
      call: vi.fn(invokeCore).mockImplementation((method, request) => invokeCore(method, request, 5000)),
    } as unknown as CoreTransport;
    const reads = new CoreReadClient(transport, { CORE_READ_CACHE_TTL_MS: 5000 } as Env);
    const writes = new CoreWriteClient(transport, reads);

    await Promise.all([reads.listParticipantsByTenant('family', token), reads.listParticipantsByTenant('family', token)]);
    expect(listParticipantsByTenant).toHaveBeenCalledTimes(1);
    await writes.call(transport.users.changeRole, { id: 'user', roleKey: 'adult' }, token);
    await reads.listParticipantsByTenant('family', token);
    expect(listParticipantsByTenant).toHaveBeenCalledTimes(2);
    await reads.listParticipantsByTenant('other', token);
    expect(listParticipantsByTenant).toHaveBeenCalledTimes(3);
  });

  it('does not let an invalidated in-flight read repopulate the cache', async () => {
    const cache = new TtlCache(5000);
    let complete!: (value: string) => void;
    const old = cache.read('key', () => new Promise<string>((resolve) => { complete = resolve; }));
    await Promise.resolve();
    cache.clear();
    await expect(cache.read('key', async () => 'new')).resolves.toBe('new');
    complete('old');
    await expect(old).resolves.toBe('old');
    await expect(cache.read('key', async () => 'unused')).resolves.toBe('new');
  });

  it('retries invalid and expired sessions without evicting a valid session from a full cache', async () => {
    const actor: Session = {
      userId: 'user', email: 'member@example.test', roleKey: 'adult', tenantId: 'family', permissionKeys: [],
      expiresAtMs: Date.now() + 60000,
    };
    const authenticateAccessToken = vi.fn<CoreAuthRpc['authenticateAccessToken']>()
      .mockReturnValue(of({ actor }));
    const transport = {
      auth: { authenticateAccessToken },
      call: vi.fn(invokeCore).mockImplementation((method, request) => invokeCore(method, request, 5000)),
    } as unknown as CoreTransport;
    const reads = new CoreReadClient(transport, { CORE_READ_CACHE_TTL_MS: 60000 } as Env);

    await Promise.all(Array.from({ length: 2048 }, (_, index) => reads.authenticate(`session-${index}`)));
    authenticateAccessToken.mockClear();
    for (const [token, rejectedActor] of [['invalid', undefined], ['expired', { ...actor, expiresAtMs: 0 }]] as const) {
      authenticateAccessToken.mockReturnValueOnce(of({ actor: rejectedActor })).mockReturnValueOnce(of({ actor: rejectedActor }));
      await expect(reads.authenticate(token)).resolves.toBeUndefined();
      await expect(reads.authenticate(token)).resolves.toBeUndefined();
    }
    await expect(reads.authenticate('session-0')).resolves.toEqual(actor);
    expect(authenticateAccessToken.mock.calls.map(([request]) => request.token)).toEqual([
      'invalid', 'invalid', 'expired', 'expired',
    ]);
  });

  it('expires entries and retries a rejected load', async () => {
    vi.useFakeTimers();
    try {
      const cache = new TtlCache(10);
      await expect(cache.read('key', async () => { throw new Error('grpc off'); })).rejects.toThrow('grpc off');
      await expect(cache.read('key', async () => 'old')).resolves.toBe('old');
      vi.advanceTimersByTime(11);
      await expect(cache.read('key', async () => 'new')).resolves.toBe('new');
    } finally {
      vi.useRealTimers();
    }
  });
});
