import { Body, Controller, Get, Param, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import type { RoleInput, RoleRecord } from '@app/contracts';
import { createRoleSchema, keySchema, roleFields } from '@app/contracts/dtos';
import { CurrentUser, RequireRoles, UserRole, ZodValidationPipe, type CurrentSession } from '@app/core';
import { CoreReadClient } from '@app/core/access/core-read.client';
import { ZodApiBody } from '../../common/openapi';
import { CoreWriteClient } from './core-write.client';

@ApiTags('Roles')
@ApiCookieAuth('accessToken')
@ApiBearerAuth()
@RequireRoles(UserRole.SUPER_ADMIN)
@Controller()
export class RolesController {
  constructor(private readonly reads: CoreReadClient, private readonly core: CoreWriteClient) {}

  @Get('permissions')
  @RequireRoles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  permissions(@CurrentUser() current: CurrentSession) {
    return this.reads.permissions(current.token);
  }

  @Get('roles')
  roles(@CurrentUser() current: CurrentSession) {
    return this.reads.roles(current.token);
  }

  @Post('roles')
  @ZodApiBody(createRoleSchema)
  async createRole(
    @CurrentUser() current: CurrentSession,
    @Body(new ZodValidationPipe(createRoleSchema, 'ROLE_INVALID')) input: RoleRecord,
  ) {
    return { role: await this.core.call(this.core.transport.rbac.createRole, input, current.token) };
  }

  @Get('roles/:key')
  async findRole(
    @CurrentUser() current: CurrentSession,
    @Param('key', new ZodValidationPipe(keySchema.shape.key, 'ROLE_NOT_FOUND', 404)) key: string,
  ) {
    return { role: await this.reads.role(key, current.token) };
  }

  @Put('roles/:key')
  @ZodApiBody(roleFields)
  async updateRole(
    @CurrentUser() current: CurrentSession,
    @Param('key', new ZodValidationPipe(keySchema.shape.key, 'ROLE_NOT_FOUND', 404)) key: string,
    @Body(new ZodValidationPipe(roleFields, 'ROLE_INVALID')) input: RoleInput,
  ) {
    return { role: await this.core.call(this.core.transport.rbac.updateRole, { key, ...input }, current.token) };
  }
}
