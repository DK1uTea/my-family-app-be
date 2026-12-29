import { Injectable, SetMetadata, type CallHandler, type ExecutionContext, type NestInterceptor } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Response } from 'express';
import { map } from 'rxjs';

const RESPONSE = Symbol('RESPONSE');
type ResponseOptions = { raw: true } | { message?: string; status?: number };

export const RawResponse = () => SetMetadata(RESPONSE, { raw: true } satisfies ResponseOptions);
export const ResponseMessage = (message: string, status?: number) => SetMetadata(RESPONSE, { message, status });

@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler) {
    const options = this.reflector.getAllAndOverride<ResponseOptions>(RESPONSE, [
      context.getHandler(), context.getClass(),
    ]);
    if (options && 'raw' in options) return next.handle();
    const response = context.switchToHttp().getResponse<Response>();
    return next.handle().pipe(map((data: unknown) => {
      const status = options?.status ?? response.statusCode;
      return { status, message: options?.message ?? (status === 201 ? 'Created' : 'OK'), data };
    }));
  }
}
