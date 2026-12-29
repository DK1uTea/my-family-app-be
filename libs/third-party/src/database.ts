import { Pool } from '@neondatabase/serverless';
import { Global, Inject, Injectable, Logger, Module, type OnApplicationShutdown } from '@nestjs/common';
import { drizzle, type NeonDatabase } from 'drizzle-orm/neon-serverless';
import { ENV, EnvModule, type Env } from '@app/core/env';
import * as schema from '@app/schema';

export const DATABASE = Symbol('DATABASE');
export type Database = NeonDatabase<typeof schema>;

@Injectable()
class NeonConnection implements OnApplicationShutdown {
  private readonly pool: Pool;
  readonly db: Database;

  constructor(@Inject(ENV) env: Env) {
    this.pool = new Pool({ connectionString: env.DATABASE_URL, connectionTimeoutMillis: 5000 });
    const logger = new Logger(NeonConnection.name);
    this.pool.on('error', () => logger.error('An idle Neon connection failed.'));
    this.db = drizzle(this.pool, { schema });
  }

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}

@Global()
@Module({
  imports: [EnvModule],
  providers: [
    NeonConnection,
    { provide: DATABASE, inject: [NeonConnection], useFactory: (connection: NeonConnection) => connection.db },
  ],
  exports: [DATABASE],
})
export class DatabaseModule {}
