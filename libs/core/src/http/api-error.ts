import { HttpException } from '@nestjs/common';
import { readGrpcError, type ErrorDetails } from '@app/contracts';

export class ApiError extends HttpException {
  constructor(status: number, key: string, details?: ErrorDetails) {
    super({ status, message: key, error_code: key, ...details }, status);
  }
}

export function fromGrpcError(error: unknown): unknown {
  const parsed = readGrpcError(error);
  return parsed ? new ApiError(parsed.status, parsed.key, parsed.details) : error;
}
