import 'dotenv/config';
import { Pool } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { migrate } from 'drizzle-orm/neon-serverless/migrator';

async function run() {
  const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!connectionString) throw new Error('Missing DATABASE_URL or DATABASE_URL_UNPOOLED.');

  const pool = new Pool({ connectionString, connectionTimeoutMillis: 5000 });
  try {
    await migrate(drizzle(pool), { migrationsFolder: 'drizzle/migrations' });
  } finally {
    await pool.end();
  }
}

run().catch(() => {
  console.error('Database migration failed. Check the configured Neon connection and migration history.');
  process.exitCode = 1;
});
