import { z } from 'zod';
import { describe, expect, it } from 'vitest';
import { paginationSchema } from '@app/contracts/dtos';
import { ZodValidationPipe } from '@app/core/http/zod-validation.pipe';

describe('ZodValidationPipe', () => {
  it('returns transformed DTOs and applies defaults', () => {
    const pipe = new ZodValidationPipe(paginationSchema, 'PAGINATION_INVALID');
    expect(pipe.transform({ page: '02' })).toEqual({ page: 2, limit: 10 });
  });

  it('uses the configured status and key without echoing raw input', () => {
    const pipe = new ZodValidationPipe(z.uuid(), 'EVENT_TIMELINE_EVENT_NOT_FOUND', 404);
    expect(() => pipe.transform('invalid')).toThrow(expect.objectContaining({
      response: {
        status: 404, message: 'EVENT_TIMELINE_EVENT_NOT_FOUND', error_code: 'EVENT_TIMELINE_EVENT_NOT_FOUND',
      },
    }));
  });
});
