import { Global, Module } from '@nestjs/common';
import { config } from 'dotenv';
import { z } from 'zod';

const optionalText = z.preprocess((value) => value === '' ? undefined : value, z.string().min(1).optional());
const optionalUrl = z.preprocess((value) => value === '' ? undefined : value, z.url({ protocol: /^https?$/ }).optional());
const optionalPostgres = z.preprocess(
  (value) => value === '' ? undefined : value,
  z.url({ protocol: /^postgres(ql)?$/ }).optional(),
);
const flag = z.enum(['true', 'false']).default('false').transform((value) => value === 'true');
const address = (fallback: string) => z.string().regex(/^(?:[^:\s]+|\[[0-9a-f:]+\]):\d{1,5}$/i)
  .refine((value) => {
    const port = Number(value.split(':').at(-1));
    return port > 0 && port <= 65535;
  }).default(fallback);

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  CORE_GRPC_BIND_URL: address('0.0.0.0:50051'),
  CORE_GRPC_URL: address('127.0.0.1:50051'),
  CORE_GRPC_TIMEOUT_MS: z.coerce.number().int().positive().max(60_000).default(5000),
  CORE_READ_CACHE_TTL_MS: z.coerce.number().int().min(0).max(60_000).default(3000),
  CORS_ORIGINS: z.string().default('http://localhost:3000')
    .transform((value) => value.split(',').map((origin) => origin.trim()).filter(Boolean))
    .pipe(z.array(z.url({ protocol: /^https?$/ })).transform((origins) => origins.map((origin) => new URL(origin).origin))),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  DATABASE_URL_UNPOOLED: optionalPostgres,
  NEON_BRANCH: optionalText,
  ACCESS_TOKEN_SECRET: z.string().min(32),
  REFRESH_TOKEN_SECRET: z.string().min(32),
  RECAPTCHA_SECRET_KEY: optionalText,
  SKIP_CAPTCHA_VERIFICATION: flag,
  API_DOCS_ENABLED: flag,
  S3_ENDPOINT: optionalUrl,
  S3_REGION: z.string().min(1).default('auto'),
  S3_BUCKET: optionalText,
  S3_ACCESS_KEY_ID: optionalText,
  S3_SECRET_ACCESS_KEY: optionalText,
  S3_PUBLIC_BASE_URL: optionalUrl,
  S3_PRESIGNED_UPLOAD_TTL_SECONDS: z.coerce.number().int().min(1).max(3600).default(300),
  S3_FORCE_PATH_STYLE: flag,
});

export type Env = z.output<typeof schema>;
export const ENV = Symbol('ENV');
let env: Env | undefined;

export function getEnv(): Env {
  if (env) return env;
  config({ quiet: true });
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error('Invalid environment variables: ' + parsed.error.issues.map((issue) => issue.path.join('.')).join(', '));
  }
  env = parsed.data;
  return env;
}

@Global()
@Module({ providers: [{ provide: ENV, useFactory: getEnv }], exports: [ENV] })
export class EnvModule {}
