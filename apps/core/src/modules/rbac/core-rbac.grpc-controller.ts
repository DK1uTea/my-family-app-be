import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import type { Metadata } from '@grpc/grpc-js';
import { CORE_RBAC, type KeyRequest, type RoleRecord } from '@app/contracts';
import { createRoleSchema, keySchema, roleFields } from '@app/contracts/dtos';
import { UserRole } from '@app/core/access/permissions';
import { CoreSessionService } from '../../common/core-session.service';
import { failRpc, parseRpc } from '../../common/rpc-errors';
import { RolesService } from './roles.service';

@Controller()
export class CoreRbacGrpcController {
  constructor(private readonly roles: RolesService, private readonly sessions: CoreSessionService) {}

  @GrpcMethod(CORE_RBAC)
  async listPermissions(_input: unknown, metadata: Metadata) {
    await this.sessions.require(metadata, [UserRole.ADMIN, UserRole.SUPER_ADMIN]);
    return { permissions: this.roles.listPermissions() };
  }

  @GrpcMethod(CORE_RBAC)
  async listRoles(_input: unknown, metadata: Metadata) {
    await this.sessions.require(metadata, [UserRole.SUPER_ADMIN]);
    return { roles: await this.roles.list() };
  }

  @GrpcMethod(CORE_RBAC)
  async findRole(input: KeyRequest, metadata: Metadata) {
    await this.sessions.require(metadata, [UserRole.SUPER_ADMIN]);
    const { key } = parseRpc(keySchema, input, 'ROLE_NOT_FOUND');
    const role = await this.roles.findByKey(key);
    if (!role) failRpc(404, 'ROLE_NOT_FOUND');
    return role;
  }

  @GrpcMethod(CORE_RBAC)
  async createRole(input: RoleRecord, metadata: Metadata) {
    await this.sessions.require(metadata, [UserRole.SUPER_ADMIN]);
    const roleInput = parseRpc(createRoleSchema, input, 'ROLE_INVALID');
    if (!this.roles.validPermissionKeys(roleInput.permissionKeys)) failRpc(400, 'ROLE_UNKNOWN_PERMISSION');
    const role = await this.roles.create(roleInput);
    if (!role) failRpc(409, 'ROLE_ALREADY_EXISTS');
    return role;
  }

  @GrpcMethod(CORE_RBAC)
  async updateRole(input: RoleRecord, metadata: Metadata) {
    await this.sessions.require(metadata, [UserRole.SUPER_ADMIN]);
    const { key, ...roleInput } = parseRpc(roleFields.extend(keySchema.shape), input, 'ROLE_INVALID');
    const result = await this.roles.updateForAdmin(key, roleInput);
    if (result.kind === 'invalid_permissions') failRpc(400, 'ROLE_UNKNOWN_PERMISSION');
    if (result.kind === 'reserved') failRpc(403, 'ROLE_RESERVED');
    if (result.kind === 'not_found') failRpc(404, 'ROLE_NOT_FOUND');
    return result.role;
  }
}
