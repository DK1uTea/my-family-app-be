import { Inject, Injectable } from '@nestjs/common';
import type { Session } from '@app/contracts';
import {
  ROLES_REPOSITORY,
  type RoleRecord,
  type RolesRepository,
} from '@app/layer-data/core/roles';
import {
  MODULE_PERMISSIONS,
  PERMISSION_KEYS,
  ServerModuleKey,
  UserRole,
} from '@app/core/access/permissions';

export type RoleInput = { key: string; name: string; permissionKeys: string[] };
export type RoleAssignmentResult = "assigned" | "forbidden" | "not_found";
export type RoleUpdateResult =
  | { kind: "updated"; role: RoleRecord }
  | { kind: "invalid_permissions" }
  | { kind: "reserved" }
  | { kind: "not_found" };

const BUILT_IN_ROLES = new Set<string>(Object.values(UserRole));

@Injectable()
export class RolesService {
  constructor(@Inject(ROLES_REPOSITORY) private readonly repo: RolesRepository) {}

  list(): Promise<RoleRecord[]> {
    return this.repo.list();
  }

  listPermissions() {
    return MODULE_PERMISSIONS;
  }

  findByKey(key: string): Promise<RoleRecord | null> {
    return this.repo.findByKey(key);
  }

  validPermissionKeys(keys: string[]): boolean {
    return keys.every((key) =>
      PERMISSION_KEYS.includes(key as (typeof PERMISSION_KEYS)[number])
      && !key.startsWith(`${ServerModuleKey.TenantManagement}.`),
    );
  }

  async create(input: RoleInput): Promise<RoleRecord | null> {
    if (BUILT_IN_ROLES.has(input.key) || !this.validPermissionKeys(input.permissionKeys)) return null;
    if (await this.repo.findByKey(input.key)) return null;
    return this.repo.create({
      ...input,
      permissionKeys: [...new Set(input.permissionKeys)],
    });
  }

  async updateForAdmin(
    key: string,
    input: Pick<RoleInput, "name" | "permissionKeys">,
  ): Promise<RoleUpdateResult> {
    if (!this.validPermissionKeys(input.permissionKeys)) {
      return { kind: "invalid_permissions" };
    }
    if (BUILT_IN_ROLES.has(key)) return { kind: "reserved" };
    const role = await this.repo.update(key, {
      ...input,
      permissionKeys: [...new Set(input.permissionKeys)],
    });
    return role ? { kind: "updated", role } : { kind: "not_found" };
  }

  async assignForActor(
    actor: Pick<Session, 'userId' | 'roleKey' | 'tenantId'>,
    targetUserId: string,
    roleKey: string,
  ): Promise<RoleAssignmentResult> {
    if (actor.roleKey !== UserRole.ADMIN && actor.roleKey !== UserRole.SUPER_ADMIN) return "forbidden";
    if (roleKey === UserRole.SUPER_ADMIN) return "forbidden";
    if (actor.userId === targetUserId && roleKey !== UserRole.ADMIN) return "forbidden";
    if (!await this.repo.findByKey(roleKey)) return "not_found";
    if (actor.roleKey === UserRole.SUPER_ADMIN) {
      const targetTenantId = await this.repo.findUserTenantId(targetUserId);
      if (!targetTenantId) return "not_found";
      return await this.repo.assign(targetUserId, roleKey) ? "assigned" : "not_found";
    }
    if (!actor.tenantId) return "forbidden";
    return await this.repo.assignWithinTenant(targetUserId, actor.tenantId, roleKey)
      ? "assigned"
      : "not_found";
  }
}
