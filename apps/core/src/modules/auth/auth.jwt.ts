import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { AuthenticatedActor, Tokens } from '@app/contracts';
import { getEnv } from '@app/core/env';

const accessClaims = z.object({
  sub: z.uuid(),
  email: z.string(),
  roleKey: z.string().min(1),
  tenantId: z.string().nullable(),
  exp: z.number(),
});
const refreshClaims = z.object({ sub: z.uuid(), tokenId: z.string().min(1), exp: z.number() });
type AccessTokenPayload = Omit<z.infer<typeof accessClaims>, 'exp'>;

const key = (secret: string) => new TextEncoder().encode(secret);

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export async function signAccessToken(payload: AccessTokenPayload): Promise<string> {
  const { SignJWT } = await import('jose');
  return new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('15m')
    .sign(key(getEnv().ACCESS_TOKEN_SECRET));
}

export async function signRefreshToken(userId: string): Promise<string> {
  const { SignJWT } = await import('jose');
  return new SignJWT({ sub: userId, tokenId: randomUUID() })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(key(getEnv().REFRESH_TOKEN_SECRET));
}

export async function issueSessionTokens(
  userId: string,
  { email, roleKey, tenantId }: Omit<AuthenticatedActor, 'userId'>,
): Promise<Tokens> {
  const accessToken = await signAccessToken({ sub: userId, email, roleKey, tenantId });
  const refreshToken = await signRefreshToken(userId);
  return { accessToken, refreshToken };
}

async function verify<T>(token: string, secret: string, schema: z.ZodType<T>): Promise<T | null> {
  try {
    const { jwtVerify } = await import('jose');
    const { payload } = await jwtVerify(token, key(secret), {
      algorithms: ['HS256'],
      requiredClaims: ['sub', 'exp'],
    });
    return schema.safeParse(payload).data ?? null;
  } catch {
    return null;
  }
}

export function verifyAccessToken(token: string) {
  return verify(token, getEnv().ACCESS_TOKEN_SECRET, accessClaims);
}

export function verifyRefreshToken(token: string) {
  return verify(token, getEnv().REFRESH_TOKEN_SECRET, refreshClaims);
}
