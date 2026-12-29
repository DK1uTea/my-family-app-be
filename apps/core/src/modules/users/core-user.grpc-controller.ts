import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import type { Metadata } from '@grpc/grpc-js';
import { z } from 'zod';
import { CORE_USER, type IdRequest, type Profile } from '@app/contracts';
import { changeRoleSchema } from '@app/contracts/dtos';
import { hasPermission, PermissionKey, UserRole } from '@app/core/access/permissions';
import { CoreSessionService } from '../../common/core-session.service';
import { failRpc, parseRpc } from '../../common/rpc-errors';
import { RolesService } from '../rbac/roles.service';
import { UsersService } from './users.service';

const roleAssignment = changeRoleSchema.extend({ id: z.uuid() });

@Controller()
export class CoreUserGrpcController {
  constructor(
    private readonly users: UsersService,
    private readonly roles: RolesService,
    private readonly sessions: CoreSessionService,
  ) {}

  @GrpcMethod(CORE_USER)
  async me(_input: unknown, metadata: Metadata): Promise<Profile> {
    const actor = await this.sessions.require(metadata);
    const profile = await this.users.findProfileById(actor.userId);
    if (!profile) failRpc(404, 'USER_NOT_FOUND');
    return {
      ...profile,
      avatar: profile.avatar ?? undefined,
      lastLoginAt: profile.lastLoginAt ?? undefined,
      role: profile.role && {
        ...profile.role,
        permissions: profile.role.permissions ?? [],
        navbar: profile.role.navbar ?? [],
      },
      tenant: profile.tenant ?? undefined,
    };
  }

  @GrpcMethod(CORE_USER)
  async changeRole(input: IdRequest & { roleKey: string }, metadata: Metadata) {
    const actor = await this.sessions.require(metadata, [UserRole.ADMIN, UserRole.SUPER_ADMIN]);
    const { id, roleKey } = parseRpc(roleAssignment, input, 'USER_ROLE_ASSIGNMENT_INVALID');
    const result = await this.roles.assignForActor(actor.userId, id, roleKey);
    if (result === 'forbidden') failRpc(403, 'USER_ROLE_ASSIGNMENT_FORBIDDEN');
    if (result === 'not_found') failRpc(404, 'USER_ROLE_ASSIGNMENT_NOT_FOUND');
    return {};
  }

  @GrpcMethod(CORE_USER)
  async listParticipantsByTenant(input: { tenantId: string }, metadata: Metadata) {
    const actor = await this.sessions.require(metadata);
    const allowed = [PermissionKey.EventTimeline.Read, PermissionKey.EventTimeline.Create, PermissionKey.EventTimeline.Edit];
    if (!actor.tenantId || input.tenantId !== actor.tenantId) failRpc(403, 'EVENT_TIMELINE_TENANT_REQUIRED');
    if (!allowed.some((key) => hasPermission(actor.permissionKeys, key))) failRpc(403, 'AUTH_INSUFFICIENT_PERMISSION');
    return { items: await this.users.listParticipantsByTenant(actor.tenantId) };
  }

  @GrpcMethod(CORE_USER)
  getProfile() {
    // TODO: Define which profile fields this endpoint exposes.
    failRpc(501, 'USER_PROFILE_NOT_IMPLEMENTED');
  }

  @GrpcMethod(CORE_USER)
  updateProfile() {
    // TODO: Wire profile preferences and display-name updates.
    failRpc(501, 'USER_PROFILE_NOT_IMPLEMENTED');
  }

  @GrpcMethod(CORE_USER)
  getPresignedUploadUrl() {
    // TODO: Enforce avatar upload permissions and object ownership.
    failRpc(501, 'USER_AVATAR_UPLOAD_NOT_IMPLEMENTED');
  }

  @GrpcMethod(CORE_USER)
  updateAvatar() {
    // TODO: Attach the uploaded object to the caller's profile.
    failRpc(501, 'USER_AVATAR_NOT_IMPLEMENTED');
  }

  @GrpcMethod(CORE_USER)
  inviteUser() {
    // TODO: Persist tenant-scoped invitations and send invite emails.
    failRpc(501, 'USER_INVITE_NOT_IMPLEMENTED');
  }

  @GrpcMethod(CORE_USER)
  verifyInviteUser() {
    // TODO: Validate invitation expiry and status.
    failRpc(501, 'USER_VERIFY_INVITE_NOT_IMPLEMENTED');
  }

  @GrpcMethod(CORE_USER)
  acceptInvite() {
    // TODO: Consume the invite and create the invited user's credentials.
    failRpc(501, 'USER_ACCEPT_INVITE_NOT_IMPLEMENTED');
  }
}
