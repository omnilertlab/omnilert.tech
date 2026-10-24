#!/usr/bin/env tsx
/**
 * tools/db-migrate.ts - applies pending migrations (`pnpm db:migrate`).
 */
import process from 'node:process';
import { migrateCli } from '../src/lib/db/migrate';

migrateCli()
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    console.error('db:migrate FAIL - ' + (error instanceof Error ? error.message : String(error)));
    process.exit(1);
  });
