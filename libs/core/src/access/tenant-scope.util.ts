import { ApiError } from '../http/api-error';

export function requireTenantScope(actor: { tenantId?: string | null }, key: string): string {
  if (!actor.tenantId) throw new ApiError(403, key);
  return actor.tenantId;
}
