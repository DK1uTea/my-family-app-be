import { join } from 'node:path';
import { status, Metadata } from '@grpc/grpc-js';
import type { GrpcOptions } from '@nestjs/microservices';
import { firstValueFrom } from 'rxjs';
import type { RpcMethod } from './core.types';

export const CORE_PACKAGE = 'family.core.v1';
export const CORE_AUTH = 'CoreAuth';
export const CORE_USER = 'CoreUser';
export const CORE_RBAC = 'CoreRbac';
export const CORE_TENANT = 'CoreTenant';

export function coreGrpcOptions(url: string): GrpcOptions['options'] {
  return {
    url,
    package: CORE_PACKAGE,
    protoPath: join(__dirname, '../proto/core.proto'),
    loader: { arrays: true, defaults: true, longs: Number },
  };
}

export function invokeCore<Request, Response>(
  method: RpcMethod<Request, Response>,
  request: Request,
  timeoutMs: number,
  token?: string,
): Promise<Response> {
  const metadata = new Metadata();
  if (token) metadata.set('authorization', 'Bearer ' + token);
  return firstValueFrom(method(request, metadata, { deadline: Date.now() + timeoutMs }));
}

const HTTP_TO_GRPC: Readonly<Record<number, status>> = {
  400: status.INVALID_ARGUMENT,
  401: status.UNAUTHENTICATED,
  403: status.PERMISSION_DENIED,
  404: status.NOT_FOUND,
  409: status.ALREADY_EXISTS,
  429: status.RESOURCE_EXHAUSTED,
  501: status.UNIMPLEMENTED,
  503: status.UNAVAILABLE,
  504: status.DEADLINE_EXCEEDED,
};
const GRPC_TO_HTTP = new Map(Object.entries(HTTP_TO_GRPC).map(([http, grpc]) => [grpc, Number(http)]));

export type ErrorDetails = {
  attemptsRemaining?: number;
  loginBlockDuration?: number;
};
const ERROR_KEY_METADATA = 'family-error-key';
const ERROR_DETAILS_METADATA = 'family-error-details';

export function grpcError(httpStatus: number, key: string, details?: ErrorDetails) {
  const metadata = new Metadata();
  metadata.set(ERROR_KEY_METADATA, key);
  if (details) metadata.set(ERROR_DETAILS_METADATA, JSON.stringify(details));
  return { code: HTTP_TO_GRPC[httpStatus] ?? status.INTERNAL, message: key, metadata };
}

export function readGrpcError(error: unknown) {
  if (typeof error !== 'object' || error === null || !('code' in error) || typeof error.code !== 'number') {
    return undefined;
  }
  const metadata = 'metadata' in error && error.metadata instanceof Metadata ? error.metadata : undefined;
  const key = metadata?.get(ERROR_KEY_METADATA)[0];
  const httpStatus = GRPC_TO_HTTP.get(error.code) ?? 500;
  const details: ErrorDetails = {};
  const encoded = metadata?.get(ERROR_DETAILS_METADATA)[0];
  if (typeof encoded === 'string') {
    try {
      const decoded = JSON.parse(encoded);
      if (typeof decoded?.attemptsRemaining === 'number') details.attemptsRemaining = decoded.attemptsRemaining;
      if (typeof decoded?.loginBlockDuration === 'number') details.loginBlockDuration = decoded.loginBlockDuration;
    } catch {
      // Ignore malformed error metadata.
    }
  }
  return {
    status: httpStatus,
    key: typeof key === 'string' ? key : ({
      501: 'NOT_IMPLEMENTED',
      503: 'CORE_UNAVAILABLE',
      504: 'CORE_TIMEOUT',
    } as Record<number, string>)[httpStatus] ?? 'INTERNAL_SERVER_ERROR',
    details,
  };
}
