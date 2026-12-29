import { ArgumentsHost, Catch, HttpException, Logger, type ExceptionFilter } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ApiError } from './api-error';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(error: unknown, host: ArgumentsHost) {
    const context = host.switchToHttp();
    const request = context.getRequest<Request>();
    const response = context.getResponse<Response>();
    const status = error instanceof HttpException ? error.getStatus() : 500;
    const login = request.method === 'POST' && /^\/api\/v1\/auth\/login\/?$/i.test(request.path);

    if (status >= 500 && !(error instanceof ApiError)) {
      this.logger.error(`${request.method} ${request.path} failed (${error instanceof Error ? error.name : 'unknown error'}).`);
    }
    if (error instanceof ApiError) {
      response.status(login ? 200 : status).json(error.getResponse());
      return;
    }
    const key = status === 400 && login ? 'AUTH_LOGIN_MISSING_CREDENTIALS' : ({
      400: 'BAD_REQUEST',
      401: 'AUTH_SESSION_INVALID',
      403: 'AUTH_INSUFFICIENT_PERMISSION',
      404: 'NOT_FOUND',
      413: 'PAYLOAD_TOO_LARGE',
      415: 'UNSUPPORTED_MEDIA_TYPE',
    } as Record<number, string>)[status] ?? 'INTERNAL_SERVER_ERROR';
    response.status(login ? 200 : status).json({ status, message: key, error_code: key });
  }
}
