import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { TenantQuery } from '@app/contracts';
import { ENV, type Env } from '../env';
import { CoreTransport } from './core-transport';
import { TtlCache } from './ttl-cache';

@Injectable()
export class CoreReadClient {
  private readonly cache: TtlCache;

  constructor(private readonly transport: CoreTransport, @Inject(ENV) env: Env) {
    this.cache = new TtlCache(env.CORE_READ_CACHE_TTL_MS);
  }

  async authenticate(token: string) {
    const hash = createHash('sha256').update(token).digest('hex');
    const { actor } = await this.cache.read(
      'session:' + hash,
      () => this.transport.call(this.transport.auth.authenticateAccessToken, { token }),
      (result) => Boolean(result.actor && result.actor.expiresAtMs > Date.now()),
    );
    return actor && actor.expiresAtMs > Date.now() ? actor : undefined;
  }

  me(userId: string, token: string) {
    return this.cache.read('me:' + userId, () => this.transport.call(this.transport.users.me, {}, token));
  }

  listParticipantsByTenant(tenantId: string, token: string) {
    return this.cache.read('participants:' + tenantId, () =>
      this.transport.call(this.transport.users.listParticipantsByTenant, { tenantId }, token));
  }

  permissions(token: string) {
    return this.cache.read('permissions', () => this.transport.call(this.transport.rbac.listPermissions, {}, token));
  }

  roles(token: string) {
    return this.cache.read('roles', () => this.transport.call(this.transport.rbac.listRoles, {}, token));
  }

  role(key: string, token: string) {
    return this.cache.read('role:' + key, () => this.transport.call(this.transport.rbac.findRole, { key }, token));
  }

  tenants(query: TenantQuery, token: string) {
    return this.cache.read('tenants:' + JSON.stringify(query), () =>
      this.transport.call(this.transport.tenants.listTenants, query, token));
  }

  invalidate(): void {
    this.cache.clear();
  }
}
