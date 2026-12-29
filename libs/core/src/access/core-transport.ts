import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import {
  CORE_AUTH, CORE_RBAC, CORE_TENANT, CORE_USER, invokeCore,
  type CoreAuthRpc, type CoreRbacRpc, type CoreTenantRpc, type CoreUserRpc, type RpcMethod,
} from '@app/contracts';
import { ENV, type Env } from '../env';
import { fromGrpcError } from '../http/api-error';

export const CORE_TRANSPORT = Symbol('CORE_TRANSPORT');

@Injectable()
export class CoreTransport implements OnModuleInit {
  auth!: CoreAuthRpc;
  rbac!: CoreRbacRpc;
  tenants!: CoreTenantRpc;
  users!: CoreUserRpc;

  constructor(@Inject(CORE_TRANSPORT) private readonly client: ClientGrpc, @Inject(ENV) private readonly env: Env) {}

  onModuleInit() {
    this.auth = this.client.getService<CoreAuthRpc>(CORE_AUTH);
    this.rbac = this.client.getService<CoreRbacRpc>(CORE_RBAC);
    this.tenants = this.client.getService<CoreTenantRpc>(CORE_TENANT);
    this.users = this.client.getService<CoreUserRpc>(CORE_USER);
  }

  async call<Request, Response>(method: RpcMethod<Request, Response>, request: Request, token?: string) {
    try {
      return await invokeCore(method, request, this.env.CORE_GRPC_TIMEOUT_MS, token);
    } catch (error) {
      throw fromGrpcError(error);
    }
  }
}
