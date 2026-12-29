# My Family API

NestJS 11 monorepo with an HTTP API gateway and a private Core gRPC service. Core owns auth, users, roles, and tenants. API owns Event Timeline and write access to its tables. Both use the shared Neon database through Drizzle.

## Development

Use Node.js 22.12 or later and pnpm 10. Create an ignored `.env` using `.env.example` and the development Neon configuration. Use distinct random values of at least 32 characters for each JWT secret.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

API listens on port 3001. Core listens on port 50051. Swagger is at `/docs` and is enabled in development. Set `API_DOCS_ENABLED=true` to enable it in production. The liveness probe is `GET /health`. The database probe is `GET /api/v1/health/database`.

JWT access sessions use 15-minute tokens. Refresh sessions use seven-day tokens stored as hashes in Neon and rotated on refresh. The login endpoint retains the frontend's HTTP 200 response with the outcome status in the body. The development reCAPTCHA bypass requires `SKIP_CAPTCHA_VERIFICATION=true` and a non-production environment.

Password reset, invitations, and profile or avatar updates return 501 for valid requests. The storage endpoint generates a browser-to-bucket PUT URL when configured. Set the bucket, credentials, and a region for AWS S3. For Cloudflare R2, use an account endpoint with `S3_REGION=auto` and `S3_FORCE_PATH_STYLE=true`. Set `S3_PUBLIC_BASE_URL` to the HTTPS URL serving public objects when available. The request takes a `filename` query parameter.

## Database and verification

```sh
pnpm db:generate
pnpm db:migrate
pnpm db:seed
pnpm lint
pnpm typecheck
pnpm build
pnpm test
```

Use `DATABASE_URL` for application connections and `DATABASE_URL_UNPOOLED` for migrations and seed operations when provided. Seed requires `NEON_BRANCH=development` and explicit seed account credentials. The optional `pnpm db:seed --reset-existing` resets the configured seed accounts.

## Deployment

The Docker image runs as an unprivileged user. `APP_MODE=all` applies migrations, starts Core, waits for its gRPC channel, then starts API. With separate containers, run migrations ahead of startup, set `APP_MODE=core` and `APP_MODE=api`, and point `CORE_GRPC_URL` to the private Core service. Publish HTTP port 3001 and keep the gRPC listener inside the deployment network.

The build includes the protobuf contract for both services. The API caches Core reads for three seconds by default. Core mutations through the API clear that process's cache. Set `CORE_READ_CACHE_TTL_MS=0` to disable caching, including when immediate visibility is required across API replicas.
