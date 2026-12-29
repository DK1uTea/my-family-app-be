import { and, eq } from 'drizzle-orm';
import { roles, users } from '@app/schema';
import { Inject, Injectable } from '@nestjs/common';
import { DATABASE, type Database } from '@app/third-party/database';
import type { RoleRecord, RolesRepository } from './roles.repository';

@Injectable()
export class DrizzleRolesRepository implements RolesRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async list(): Promise<RoleRecord[]> {
    return this.db.select({
      key: roles.key,
      name: roles.name,
      permissionKeys: roles.permissionKeys,
    }).from(roles).orderBy(roles.name);
  }

  async findByKey(key: string): Promise<RoleRecord | null> {
    const rows = await this.db.select({
      key: roles.key,
      name: roles.name,
      permissionKeys: roles.permissionKeys,
    }).from(roles).where(eq(roles.key, key)).limit(1);
    return rows[0] ?? null;
  }

  async findUserRoleKey(userId: string): Promise<string | null> {
    const rows = await this.db.select({ roleKey: users.roleKey }).from(users)
      .where(eq(users.id, userId)).limit(1);
    return rows[0]?.roleKey ?? null;
  }

  async findUserTenantId(userId: string): Promise<string | null> {
    const rows = await this.db.select({ tenantId: users.tenantId }).from(users)
      .where(eq(users.id, userId)).limit(1);
    return rows[0]?.tenantId ?? null;
  }

  async create(role: RoleRecord): Promise<RoleRecord | null> {
    const rows = await this.db.insert(roles).values(role)
      .onConflictDoNothing({ target: roles.key })
      .returning({ key: roles.key, name: roles.name, permissionKeys: roles.permissionKeys });
    return rows[0] ?? null;
  }

  async update(key: string, role: Pick<RoleRecord, 'name' | 'permissionKeys'>): Promise<RoleRecord | null> {
    const rows = await this.db.update(roles).set(role).where(eq(roles.key, key))
      .returning({ key: roles.key, name: roles.name, permissionKeys: roles.permissionKeys });
    return rows[0] ?? null;
  }

  async assign(userId: string, roleKey: string): Promise<boolean> {
    const rows = await this.db.update(users).set({ roleKey }).where(eq(users.id, userId))
      .returning({ id: users.id });
    return rows.length > 0;
  }

  async assignWithinTenant(
    userId: string,
    tenantId: string,
    roleKey: string,
  ): Promise<boolean> {
    const rows = await this.db.update(users).set({ roleKey })
      .where(and(eq(users.id, userId), eq(users.tenantId, tenantId)))
      .returning({ id: users.id });
    return rows.length > 0;
  }
}
