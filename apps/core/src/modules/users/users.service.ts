import { Inject, Injectable } from '@nestjs/common';
import {
  USERS_REPOSITORY,
  type UpdateUserProfile,
  type UserProfileRecord,
  type UsersRepository,
} from "@app/layer-data/core/users";
import { getNavbarPermissions } from "@app/core/access/permissions";

@Injectable()
export class UsersService {
  constructor(@Inject(USERS_REPOSITORY) private readonly repo: UsersRepository) {}

  listParticipantsByTenant(tenantId: string) {
    return this.repo.listParticipantsByTenant(tenantId);
  }

  async findProfileById(userId: string): Promise<UserProfileRecord | null> {
    const profile = await this.repo.findProfileById(userId);
    if (!profile?.role) return profile;
    const permissions = Array.isArray(profile.role.permissions)
      ? profile.role.permissions
      : [];
    return {
      ...profile,
      role: { ...profile.role, permissions, navbar: getNavbarPermissions(permissions) },
    };
  }

  async updateProfile(
    userId: string,
    update: UpdateUserProfile,
  ): Promise<UserProfileRecord | null> {
    return this.repo.updateProfile(userId, update);
  }
}
