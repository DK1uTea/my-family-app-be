import { and, eq, gt, isNull } from "drizzle-orm";
import { nowUtc } from "@app/contracts/dates";
import { refreshTokens, tenants, users } from "@app/schema";
import { Inject, Injectable } from '@nestjs/common';
import { DATABASE, type Database } from '@app/third-party/database';
import type { AuthRepository } from "./auth.repository";
import type {
  AuthCredentialRecord,
  AuthIdentityRecord,
  CreateRefreshTokenData,
  RefreshTokenRecord,
} from "./auth.types";

@Injectable()
export class DrizzleAuthRepository implements AuthRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async findCredentialByEmail(
    email: string,
  ): Promise<AuthCredentialRecord | null> {
    const records = await this.db
      .select({
        userId: users.id,
        email: users.email,
        passwordHash: users.passwordHash,
        roleKey: users.roleKey,
        tenantId: users.tenantId,
        tenantIsActive: tenants.isActive,
        isLocked: users.isLocked,
        lockedUntil: users.lockedUntil,
        failedAttempts: users.failedAttempts,
        maxAttempts: users.maxAttempts,
        mustChangePassword: users.mustChangePassword,
      })
      .from(users)
      .leftJoin(tenants, eq(users.tenantId, tenants.id))
      .where(eq(users.email, email.toLowerCase().trim()))
      .limit(1);

    return records[0] ?? null;
  }

  async findIdentityById(userId: string): Promise<AuthIdentityRecord | null> {
    const records = await this.db.select({
      userId: users.id,
      email: users.email,
      roleKey: users.roleKey,
      tenantId: users.tenantId,
      tenantIsActive: tenants.isActive,
    }).from(users)
      .leftJoin(tenants, eq(users.tenantId, tenants.id))
      .where(eq(users.id, userId)).limit(1);
    return records[0] ?? null;
  }

  async recordFailedAttempt(
    userId: string,
    lockMinutes = 15,
  ): Promise<{
    isLocked: boolean;
    attemptsRemaining: number;
    lockDurationSeconds?: number;
  }> {
    return this.db.transaction(async (tx) => {
      const [current] = await tx.select({
        attempts: users.failedAttempts,
        max: users.maxAttempts,
        until: users.lockedUntil,
      }).from(users).where(eq(users.id, userId)).for('update');
      if (!current) return { isLocked: false, attemptsRemaining: 0 };
      const now = nowUtc();
      if (current.until && current.until > now) {
        return {
          isLocked: true,
          attemptsRemaining: 0,
          lockDurationSeconds: Math.ceil((current.until.getTime() - now.getTime()) / 1000),
        };
      }
      const attempts = current.attempts + 1;
      const locked = attempts >= current.max;
      await tx.update(users).set({
        failedAttempts: attempts,
        isLocked: locked,
        lockedUntil: locked ? new Date(now.getTime() + lockMinutes * 60_000) : null,
        updatedAt: now,
      }).where(eq(users.id, userId));
      return {
        isLocked: locked,
        attemptsRemaining: Math.max(0, current.max - attempts),
        ...(locked ? { lockDurationSeconds: lockMinutes * 60 } : {}),
      };
    });
  }

  async resetFailedAttempts(userId: string): Promise<void> {
    const now = nowUtc();
    await this.db
      .update(users)
      .set({
        failedAttempts: 0,
        isLocked: false,
        lockedUntil: null,
        lastLoginAt: now,
        updatedAt: now,
      })
      .where(eq(users.id, userId));
  }

  async createRefreshToken(data: CreateRefreshTokenData): Promise<string> {
    const records = await this.db
      .insert(refreshTokens)
      .values({
        userId: data.userId,
        tokenHash: data.tokenHash,
        expiresAt: data.expiresAt,
        userAgent: data.userAgent ?? null,
        ipAddress: data.ipAddress ?? null,
        createdAt: nowUtc(),
      })
      .returning({ id: refreshTokens.id });

    return records[0].id;
  }

  async findRefreshToken(
    tokenHash: string,
  ): Promise<RefreshTokenRecord | null> {
    const records = await this.db
      .select({
        id: refreshTokens.id,
        userId: refreshTokens.userId,
        tokenHash: refreshTokens.tokenHash,
        expiresAt: refreshTokens.expiresAt,
        revokedAt: refreshTokens.revokedAt,
      })
      .from(refreshTokens)
      .where(eq(refreshTokens.tokenHash, tokenHash))
      .limit(1);

    return records[0] ?? null;
  }

  async rotateRefreshToken(currentHash: string, data: CreateRefreshTokenData): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const now = nowUtc();
      const rows = await tx.update(refreshTokens)
        .set({ revokedAt: now })
        .where(and(
          eq(refreshTokens.tokenHash, currentHash),
          eq(refreshTokens.userId, data.userId),
          isNull(refreshTokens.revokedAt),
          gt(refreshTokens.expiresAt, now),
        ))
        .returning({ id: refreshTokens.id });
      if (!rows.length) return false;
      await tx.insert(refreshTokens).values(data);
      return true;
    });
  }

  async revokeRefreshToken(tokenHash: string): Promise<void> {
    await this.db
      .update(refreshTokens)
      .set({ revokedAt: nowUtc() })
      .where(and(eq(refreshTokens.tokenHash, tokenHash), isNull(refreshTokens.revokedAt)));
  }

  async revokeAllUserTokens(userId: string): Promise<void> {
    await this.db
      .update(refreshTokens)
      .set({ revokedAt: nowUtc() })
      .where(
        and(eq(refreshTokens.userId, userId)),
      );
  }
}
