#!/usr/bin/env tsx
/**
 * tools/db-seed.ts - seeds the studio database (`pnpm db:seed`).
 *
 * Runs migrations first, then seeds when the portfolio is empty, so a fresh
 * clone needs zero manual setup ([DB-2]). Pass --force to re-seed.
 */
import process from 'node:process';
import { getDb, resetDb } from '../src/lib/db/index';
import { ensureDatabaseReady } from '../src/lib/db/migrate';

async function main(): Promise<void> {
  const force = process.argv.includes('--force');
  const result = await ensureDatabaseReady({ forceSeed: force });
  console.log('db:seed OK - migrations applied: ' + String(result.migrations.applied.length) + ', already present: ' + String(result.migrations.skipped.length));
  if (result.seeded) {
    console.log('db:seed OK - seeded divisions=' + String(result.seeded.divisions) + ' projects=' + String(result.seeded.projects) + ' docs=' + String(result.seeded.docs) + ' releases=' + String(result.seeded.releases) + ' roadmap=' + String(result.seeded.roadmapItems) + ' relationships=' + String(result.seeded.relationships));
  } else {
    console.log('db:seed OK - database already seeded (use --force to re-seed)');
  }
  getDb().close();
  resetDb();
}

main()
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    console.error('db:seed FAIL - ' + (error instanceof Error ? error.message : String(error)));
    process.exit(1);
  });
