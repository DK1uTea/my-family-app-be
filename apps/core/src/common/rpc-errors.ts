import { Catch, Logger, type RpcExceptionFilter } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { throwError } from 'rxjs';
import type { z } from 'zod';
import { grpcError, type ErrorDetails } from '@app/contracts';

export function failRpc(status: number, key: string, details?: ErrorDetails): never {
  throw new RpcException(grpcError(status, key, details));
}

export function parseRpc<Schema extends z.ZodType>(schema: Schema, input: unknown, key: string): z.output<Schema> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) failRpc(400, key);
  return parsed.data;
}

@Catch()
export class CoreExceptionFilter implements RpcExceptionFilter {
  private readonly logger = new Logger(CoreExceptionFilter.name);

  catch(error: unknown) {
    if (error instanceof RpcException) return throwError(() => error.getError());
    this.logger.error(`Core operation failed (${error instanceof Error ? error.name : 'unknown error'}).`);
    return throwError(() => grpcError(500, 'INTERNAL_SERVER_ERROR'));
  }
}
