import { ApiBody } from '@nestjs/swagger';
import { z } from 'zod';

type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>['schema'];

export function ZodApiBody(schema: z.ZodType) {
  const body = z.toJSONSchema(schema, {
    io: 'input',
    unrepresentable: 'any',
    target: 'openapi-3.0',
  });
  delete body.$schema;
  return ApiBody({ schema: body as BodySchema });
}
