import { defineConfig } from 'drizzle-kit';

/** Drizzle Kit configuration ([DB-1]): SQLite dialect, schema-first, SQL output. */
export default defineConfig({
  dialect: 'sqlite',
  schema: './src/lib/db/schema.ts',
  out: './drizzle',
  dbCredentials: { url: process.env.TURSO_DATABASE_URL ?? 'file:.data/foundry.db' },
  verbose: true,
  strict: true,
});
