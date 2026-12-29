import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import type { Metadata } from '@grpc/grpc-js';
import { CORE_TENANT, type IdRequest, type Tenant, type TenantQuery, type TenantWrite } from '@app/contracts';
import { idSchema, tenantFields, tenantQueryRpcSchema } from '@app/contracts/dtos';
import { UserRole } from '@app/core/access/permissions';
import type { TenantRecord } from '@app/layer-data/core/tenants';
import { CoreSessionService } from '../../common/core-session.service';
import { failRpc, parseRpc } from '../../common/rpc-errors';
import { TenantsService } from './tenants.service';

function toWire(tenant: TenantRecord): Tenant {
  return {
    ...tenant,
    description: tenant.description ?? undefined,
    createdAt: tenant.createdAt.toISOString(),
    updatedAt: tenant.updatedAt.toISOString(),
  };
}

function readPayload(input: TenantWrite) {
  return parseRpc(tenantFields, {
    name: input.name,
    description: input.clearDescription ? null : input.description,
  }, 'TENANT_INVALID');
}

@Controller()
export class CoreTenantGrpcController {
  constructor(private readonly tenants: TenantsService, private readonly sessions: CoreSessionService) {}

  @GrpcMethod(CORE_TENANT)
  async listTenants(input: TenantQuery, metadata: Metadata) {
    await this.sessions.require(metadata, [UserRole.SUPER_ADMIN]);
    const query = parseRpc(tenantQueryRpcSchema, input, 'TENANT_PAGINATION_INVALID');
    const result = await this.tenants.list(query);
    return { ...result, items: result.items.map(toWire) };
  }

  @GrpcMethod(CORE_TENANT)
  async createTenant(input: TenantWrite, metadata: Metadata) {
    await this.sessions.require(metadata, [UserRole.SUPER_ADMIN]);
    const payload = readPayload(input);
    const tenant = await this.tenants.create({ name: payload.name, description: payload.description || null });
    if (!tenant) failRpc(409, 'TENANT_ID_EXISTS');
    return toWire(tenant);
  }

  @GrpcMethod(CORE_TENANT)
  async updateTenant(input: TenantWrite & IdRequest, metadata: Metadata) {
    await this.sessions.require(metadata, [UserRole.SUPER_ADMIN]);
    const { id } = parseRpc(idSchema, input, 'TENANT_INVALID');
    const payload = readPayload(input);
    const tenant = await this.tenants.update(id, {
      name: payload.name,
      description: payload.description === '' ? null : payload.description,
    });
    if (!tenant) failRpc(404, 'TENANT_NOT_FOUND');
    return toWire(tenant);
  }

  @GrpcMethod(CORE_TENANT)
  async activateTenant(input: IdRequest, metadata: Metadata) {
    await this.sessions.require(metadata, [UserRole.SUPER_ADMIN]);
    const { id } = parseRpc(idSchema, input, 'TENANT_INVALID');
    const tenant = await this.tenants.activate(id);
    if (!tenant) failRpc(404, 'TENANT_NOT_FOUND');
    return toWire(tenant);
  }

  @GrpcMethod(CORE_TENANT)
  async deactivateTenant(input: IdRequest, metadata: Metadata) {
    await this.sessions.require(metadata, [UserRole.SUPER_ADMIN]);
    const { id } = parseRpc(idSchema, input, 'TENANT_INVALID');
    const tenant = await this.tenants.deactivate(id);
    if (!tenant) failRpc(404, 'TENANT_NOT_FOUND');
    return toWire(tenant);
  }
}
