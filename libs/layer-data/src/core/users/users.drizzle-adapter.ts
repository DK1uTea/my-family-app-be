import { asc, eq } from "drizzle-orm";
import type { DateFormat } from "@app/contracts/dates";
import { nowUtc } from "@app/contracts/dates";
import { roles, tenants, userPreferences, users } from "@app/schema";
import { Inject, Injectable } from '@nestjs/common';
import { DATABASE, type Database } from '@app/third-party/database';
import type { UsersRepository } from "./users.repository";
import type {
  UpdateUserProfile,
  UserPreferencesRecord,
  UserProfileRecord,
} from "./users.types";

const DEFAULT_PREFERENCES: UserPreferencesRecord = {
  preferredLanguage: "vi",
  appearance: "light",
  currency: "VND",
  dateFormat: "DD/MM/YYYY",
};

@Injectable()
export class DrizzleUsersRepository implements UsersRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  listParticipantsByTenant(tenantId: string) {
    return this.db.select({
      id: users.id,
      firstName: users.firstName,
      lastName: users.lastName,
      email: users.email,
    }).from(users).where(eq(users.tenantId, tenantId))
      .orderBy(asc(users.firstName), asc(users.lastName), asc(users.id));
  }

  async findProfileById(userId: string): Promise<UserProfileRecord | null> {
    const userRows = await this.db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    const user = userRows[0];
    if (!user) return null;

    const roleRows = user.roleKey
      ? await this.db.select().from(roles).where(eq(roles.key, user.roleKey)).limit(1)
      : [];
    const role = roleRows[0];
    const permissionKeys = Array.isArray(role?.permissionKeys) ? role.permissionKeys : [];

    const prefRows = await this.db
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId))
      .limit(1);

    const pref = prefRows[0];
    const tenantRows = user.tenantId
      ? await this.db.select({ id: tenants.id, name: tenants.name, isActive: tenants.isActive })
          .from(tenants).where(eq(tenants.id, user.tenantId)).limit(1)
      : [];
    const preferences: UserPreferencesRecord = {
      preferredLanguage:
        (pref?.preferredLanguage as "vi" | "en") ??
        DEFAULT_PREFERENCES.preferredLanguage,
      appearance:
        (pref?.appearance as "light" | "dark") ??
        DEFAULT_PREFERENCES.appearance,
      currency: pref?.currency ?? DEFAULT_PREFERENCES.currency,
      dateFormat:
        (pref?.dateFormat as DateFormat) ?? DEFAULT_PREFERENCES.dateFormat,
    };

    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      avatar: user.avatar,
      lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
      role: {
        key: role?.key,
        name: role?.name,
        permissions: permissionKeys,
      },
      tenant: tenantRows[0] ?? null,
      preferences,
    };
  }

  async updateProfile(
    userId: string,
    update: UpdateUserProfile,
  ): Promise<UserProfileRecord | null> {
    const now = nowUtc();
    const userUpdates: Partial<typeof users.$inferInsert> = {
      updatedAt: now,
    };

    if (update.firstName !== undefined) userUpdates.firstName = update.firstName;
    if (update.lastName !== undefined) userUpdates.lastName = update.lastName;
    if (update.avatar !== undefined) userUpdates.avatar = update.avatar;

    await this.db.update(users).set(userUpdates).where(eq(users.id, userId));

    if (update.preferences) {
      await this.db
        .insert(userPreferences)
        .values({
          userId,
          preferredLanguage: update.preferences.preferredLanguage ?? "vi",
          appearance: update.preferences.appearance ?? "light",
          currency: update.preferences.currency ?? "VND",
          dateFormat: update.preferences.dateFormat ?? "DD/MM/YYYY",
        })
        .onConflictDoUpdate({
          target: userPreferences.userId,
          set: {
            preferredLanguage: update.preferences.preferredLanguage,
            appearance: update.preferences.appearance,
            currency: update.preferences.currency,
            dateFormat: update.preferences.dateFormat,
          },
        });
    }

    return this.findProfileById(userId);
  }
}
