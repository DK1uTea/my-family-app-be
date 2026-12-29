import { Injectable } from '@nestjs/common';
import type { Metadata } from '@grpc/grpc-js';
import type { Session } from '@app/contracts';
import { AuthService } from '../modules/auth/auth.service';
import { RolesService } from '../modules/rbac/roles.service';
import { failRpc } from './rpc-errors';

@Injectable()
export class CoreSessionService {
  constructor(private readonly auth: AuthService, private readonly roles: RolesService) {}

  async authenticate(token: string): Promise<Session | undefined> {
    const identity = await this.auth.authenticateAccessToken(token);
    if (!identity) return undefined;
    const role = await this.roles.findByKey(identity.roleKey);
    return {
      ...identity,
      tenantId: identity.tenantId ?? undefined,
      permissionKeys: Array.isArray(role?.permissionKeys) ? role.permissionKeys : [],
    };
  }

  async require(metadata: Metadata, roles?: readonly string[]) {
    const header = metadata.get('authorization')[0];
    const token = typeof header === 'string' && header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) failRpc(401, 'AUTH_SESSION_INVALID');
    const actor = await this.authenticate(token);
    if (!actor) failRpc(401, 'AUTH_SESSION_INVALID');
    if (roles && !roles.includes(actor.roleKey)) failRpc(403, 'AUTH_INSUFFICIENT_PERMISSION');
    return actor;
  }
}
