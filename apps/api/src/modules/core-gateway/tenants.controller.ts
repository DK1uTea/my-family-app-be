import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiCookieAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { TENANT_SORT_OPTIONS, type Tenant, type TenantInput, type TenantSort, type TenantWrite } from '@app/contracts';
import { firstQueryValue, idSchema, paginationSchema, tenantFields, tenantSearch, tenantSort } from '@app/contracts/dtos';
import {
  CurrentUser, PermissionKey, RequirePermissions, RequireRoles, UserRole, ZodValidationPipe, paginate, type CurrentSession,
} from '@app/core';
import { CoreReadClient } from '@app/core/access/core-read.client';
import { ZodApiBody } from '../../common/openapi';
import { CoreWriteClient } from './core-write.client';

const searchPipe = new ZodValidationPipe(z.preprocess(firstQueryValue, tenantSearch.default('')), 'TENANT_SEARCH_TOO_LONG');
const paginationPipe = new ZodValidationPipe(paginationSchema, 'TENANT_PAGINATION_INVALID');
const sortPipe = new ZodValidationPipe(z.preprocess(firstQueryValue, tenantSort.default(TENANT_SORT_OPTIONS[0])), 'TENANT_SORT_INVALID');

function toPayload(input: TenantInput): TenantWrite {
  return {
    name: input.name,
    description: input.description || undefined,
    clearDescription: input.description === null || input.description === '',
  };
}

function toJson(tenant: Tenant) {
  return { ...tenant, description: tenant.description ?? null };
}

@ApiTags('Tenants')
@ApiCookieAuth('accessToken')
@ApiBearerAuth()
@RequireRoles(UserRole.SUPER_ADMIN)
@Controller('tenants')
export class TenantsController {
  constructor(private readonly reads: CoreReadClient, private readonly core: CoreWriteClient) {}

  @Get()
  @RequirePermissions(PermissionKey.TenantManagement.Read)
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'sort', required: false, enum: [...TENANT_SORT_OPTIONS] })
  async list(
    @CurrentUser() current: CurrentSession,
    @Query() query: { search?: unknown; sort?: TenantSort },
  ) {
    const search = searchPipe.transform(query.search);
    const pagination = paginationPipe.transform(query);
    const sort = sortPipe.transform(query.sort);
    const page = await this.reads.tenants({ search, sort, ...pagination }, current.token);
    return paginate({ ...page, items: page.items.map(toJson) });
  }

  @Post()
  @RequirePermissions(PermissionKey.TenantManagement.Create)
  @ZodApiBody(tenantFields)
  async create(
    @CurrentUser() current: CurrentSession,
    @Body(new ZodValidationPipe(tenantFields, 'TENANT_INVALID')) input: TenantInput,
  ) {
    return { tenant: toJson(await this.core.call(this.core.transport.tenants.createTenant, toPayload(input), current.token)) };
  }

  @Patch(':id')
  @RequirePermissions(PermissionKey.TenantManagement.Edit)
  @ZodApiBody(tenantFields)
  async update(
    @CurrentUser() current: CurrentSession,
    @Param('id', new ZodValidationPipe(idSchema.shape.id, 'TENANT_INVALID')) id: string,
    @Body(new ZodValidationPipe(tenantFields, 'TENANT_INVALID')) input: TenantInput,
  ) {
    const tenant = await this.core.call(this.core.transport.tenants.updateTenant, { id, ...toPayload(input) }, current.token);
    return { tenant: toJson(tenant) };
  }

  @Patch(':id/activate')
  @RequirePermissions(PermissionKey.TenantManagement.Status)
  async activate(
    @CurrentUser() current: CurrentSession,
    @Param('id', new ZodValidationPipe(idSchema.shape.id, 'TENANT_INVALID')) id: string,
  ) {
    return { tenant: toJson(await this.core.call(this.core.transport.tenants.activateTenant, { id }, current.token)) };
  }

  @Patch(':id/deactivate')
  @RequirePermissions(PermissionKey.TenantManagement.Status)
  async deactivate(
    @CurrentUser() current: CurrentSession,
    @Param('id', new ZodValidationPipe(idSchema.shape.id, 'TENANT_INVALID')) id: string,
  ) {
    return { tenant: toJson(await this.core.call(this.core.transport.tenants.deactivateTenant, { id }, current.token)) };
  }
}
