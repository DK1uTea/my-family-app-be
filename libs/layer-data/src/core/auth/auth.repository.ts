import type {
  AuthCredentialRecord,
  AuthIdentityRecord,
  CreateRefreshTokenData,
  RefreshTokenRecord,
} from "./auth.types";

/** Persistence contract for looking up password-based identities and session tokens. */
export interface AuthRepository {
  findCredentialByEmail(email: string): Promise<AuthCredentialRecord | null>;
  findIdentityById(userId: string): Promise<AuthIdentityRecord | null>;
  recordFailedAttempt(
    userId: string,
    lockMinutes?: number,
  ): Promise<{
    isLocked: boolean;
    attemptsRemaining: number;
    lockDurationSeconds?: number;
  }>;
  resetFailedAttempts(userId: string): Promise<void>;
  createRefreshToken(data: CreateRefreshTokenData): Promise<string>;
  rotateRefreshToken(currentHash: string, data: CreateRefreshTokenData): Promise<boolean>;
  findRefreshToken(tokenHash: string): Promise<RefreshTokenRecord | null>;
  revokeRefreshToken(tokenHash: string): Promise<void>;
  revokeAllUserTokens(userId: string): Promise<void>;
}
