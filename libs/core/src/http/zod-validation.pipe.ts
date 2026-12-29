import type { PipeTransform } from '@nestjs/common';
import type { z } from 'zod';
import { ApiError } from './api-error';

export class ZodValidationPipe<Schema extends z.ZodType> implements PipeTransform<unknown, z.output<Schema>> {
  constructor(
    private readonly schema: Schema,
    private readonly key = 'BAD_REQUEST',
    private readonly status = 400,
  ) {}

  transform(input: unknown): z.output<Schema> {
    const parsed = this.schema.safeParse(input);
    if (!parsed.success) throw new ApiError(this.status, this.key);
    return parsed.data;
  }
}
