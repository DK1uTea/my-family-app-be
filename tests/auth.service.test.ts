import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import bcrypt from 'bcryptjs';
import { AuthService } from '../apps/core/src/modules/auth/auth.service';
import { hashToken, signAccessToken, signRefreshToken } from '../apps/core/src/modules/auth/auth.jwt';
import type { AuthCredentialRecord, AuthRepository } from '@app/layer-data/core/auth';

const userId = '11988e9d-6e65-4092-9740-bcb46405416e';
const login = { email: 'member@example.test', password: 'example-password' };
let credential: AuthCredentialRecord;

beforeAll(async () => {
  vi.stubEnv('DATABASE_URL', 'postgresql://example.test/family');
  vi.stubEnv('ACCESS_TOKEN_SECRET', 'unit-test-access-secret-with-at-least-32-characters');
  vi.stubEnv('REFRESH_TOKEN_SECRET', 'unit-test-refresh-secret-with-at-least-32-characters');
  credential = {
    userId, email: login.email, passwordHash: await bcrypt.hash(login.password, 4),
    roleKey: 'admin', tenantId: 'default', tenantIsActive: true,
    isLocked: false, lockedUntil: null, failedAttempts: 0, maxAttempts: 5, mustChangePassword: false,
  };
});
afterAll(() => vi.unstubAllEnvs());

function repository() {
  return {
    findCredentialByEmail: vi.fn<AuthRepository['findCredentialByEmail']>().mockResolvedValue(credential),
    findIdentityById: vi.fn<AuthRepository['findIdentityById']>().mockResolvedValue(credential),
    recordFailedAttempt: vi.fn<AuthRepository['recordFailedAttempt']>(),
    resetFailedAttempts: vi.fn<AuthRepository['resetFailedAttempts']>(),
    createRefreshToken: vi.fn<AuthRepository['createRefreshToken']>(),
    rotateRefreshToken: vi.fn<AuthRepository['rotateRefreshToken']>(),
    findRefreshToken: vi.fn<AuthRepository['findRefreshToken']>(),
    revokeRefreshToken: vi.fn<AuthRepository['revokeRefreshToken']>(),
    revokeAllUserTokens: vi.fn<AuthRepository['revokeAllUserTokens']>(),
  } satisfies AuthRepository;
}

describe('AuthService', () => {
  it('issues signed tokens and stores a hash of the refresh token', async () => {
    const repo = repository();
    const auth = new AuthService(repo);
    const result = await auth.login(login);
    expect(result).toMatchObject({ success: true, status: 200, message: 'OK' });
    expect(repo.resetFailedAttempts).toHaveBeenCalledWith(userId);
    expect(repo.createRefreshToken).toHaveBeenCalledWith(expect.objectContaining({
      userId, tokenHash: hashToken(result.data!.refreshToken),
    }));
    expect(await auth.authenticateAccessToken(result.data!.accessToken)).toMatchObject({
      userId, roleKey: 'admin', tenantId: 'default',
    });
    expect(await auth.authenticateAccessToken(result.data!.refreshToken)).toBeNull();
  });

  it('preserves the password-change status and refuses inactive tenants', async () => {
    const repo = repository();
    const auth = new AuthService(repo);
    repo.findCredentialByEmail.mockResolvedValueOnce({ ...credential, mustChangePassword: true });
    expect(await auth.login(login)).toMatchObject({ status: 203, message: 'AUTH_PASSWORD_CHANGE_REQUIRED' });
    repo.findCredentialByEmail.mockResolvedValueOnce({ ...credential, tenantIsActive: false });
    expect(await auth.login(login)).toEqual({ success: false, status: 403, errorCode: 'AUTH.TENANT_ACCESS_DENIED' });
    expect(repo.createRefreshToken).toHaveBeenCalledTimes(1);
  });

  it('returns the remaining attempts and lock duration from the repository', async () => {
    const repo = repository();
    const auth = new AuthService(repo);
    repo.recordFailedAttempt.mockResolvedValueOnce({ isLocked: false, attemptsRemaining: 1 });
    expect(await auth.login({ ...login, password: 'wrong' })).toMatchObject({ errorCode: 'WRONG_PASSWORD', attemptsRemaining: 1 });
    repo.recordFailedAttempt.mockResolvedValueOnce({ isLocked: true, attemptsRemaining: 0, lockDurationSeconds: 900 });
    expect(await auth.login({ ...login, password: 'wrong' })).toMatchObject({
      errorCode: 'AUTH.LOGIN.ACCOUNT_LOCKED', loginBlockDuration: 900,
    });
    repo.findCredentialByEmail.mockResolvedValueOnce({
      ...credential, isLocked: true, lockedUntil: new Date(Date.now() + 800_000),
    });
    expect(await auth.login(login)).toMatchObject({ errorCode: 'AUTH.LOGIN.ACCOUNT_LOCKED' });
    expect(repo.recordFailedAttempt).toHaveBeenCalledTimes(2);
  });

  it('refuses issued access tokens after a role change', async () => {
    const repo = repository();
    repo.findIdentityById.mockResolvedValue({ ...credential, roleKey: 'adult' });
    const token = await signAccessToken({ sub: userId, email: login.email, tenantId: 'default', roleKey: 'admin' });
    expect(await new AuthService(repo).authenticateAccessToken(token)).toBeNull();
  });

  it('rotates refresh tokens with a unique token ID and rejects a lost rotation race', async () => {
    const repo = repository();
    const auth = new AuthService(repo);
    const token = await signRefreshToken(userId);
    const hash = hashToken(token);
    repo.findRefreshToken.mockResolvedValue({
      id: 'refresh-id', userId, tokenHash: hash, revokedAt: null, expiresAt: new Date(Date.now() + 60_000),
    });
    repo.rotateRefreshToken.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const result = await auth.refresh(token);
    expect(result).toMatchObject({ success: true, status: 200 });
    expect(result.data?.refreshToken).not.toBe(token);
    expect(repo.rotateRefreshToken).toHaveBeenCalledWith(hash, expect.objectContaining({
      userId, tokenHash: hashToken(result.data!.refreshToken),
    }));
    expect(await auth.refresh(token)).toMatchObject({ success: false, message: 'AUTH_REFRESH_TOKEN_INVALID' });
  });
});
