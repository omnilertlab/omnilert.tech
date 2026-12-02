/**
 * Migration runner + first-read bootstrap ([DB-2]).
 *
 * `ensureDatabaseReady()` is idempotent and safe to call on every request:
 *   1. apply connection pragmas,
 *   2. run pending SQL migrations from `drizzle/` (tracked in `__migrations`),
 *   3. when `site_settings` or `projects` is empty, seed inside a transaction.
 *
 * Migrations are plain SQL files applied in lexical order, so the same runner
 * works for local SQLite, Turso, tests and the `pnpm db:migrate` script.
 */
import 'server-only';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import type { Client } from '@libsql/client';
import { envFromProcess } from '@/lib/config';
import { applyPragmas, getDb, type DbHandle } from '@/lib/db/index';
import { repairFounderProductionContent, seedStudioDatabase, type SeedSummary } from '@/lib/seed';
import { applySqlTolerantly, IDEMPOTENT_COLUMNS_DIRECTIVE, splitStatements } from '@/lib/db/sql-split';

export { IDEMPOTENT_COLUMNS_DIRECTIVE, splitStatements };

export const MIGRATIONS_DIR = 'drizzle';
export const MIGRATIONS_TABLE = '__migrations';

export interface MigrationResult {
  readonly applied: string[];
  readonly skipped: string[];
}

export interface BootstrapResult {
  readonly migrations: MigrationResult;
  readonly seeded: SeedSummary | null;
}

function migrationsPath(baseDir?: string): string {
  if (baseDir) return baseDir;
  const fromEnv = envFromProcess().MIGRATIONS_DIR;
  return fromEnv && fromEnv.trim().length > 0 ? fromEnv.trim() : path.resolve(process.cwd(), MIGRATIONS_DIR);
}

/** Lists migration files (`*.sql`) in lexical order. */
export function listMigrationFiles(baseDir?: string): string[] {
  const dir = migrationsPath(baseDir);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith('.sql'))
    .sort((a, b) => a.localeCompare(b));
}

async function tableExists(client: Client, table: string): Promise<boolean> {
  const result = await client.execute({ sql: "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?", args: [table] });
  return result.rows.length > 0;
}

async function ensureMigrationsTable(client: Client): Promise<void> {
  await client.execute(`CREATE TABLE IF NOT EXISTS ${MIGRATIONS_TABLE} (
    id TEXT PRIMARY KEY,
    applied_at INTEGER NOT NULL
  )`);
}

/** Applies every pending `*.sql` migration exactly once. */
export async function runMigrations(client: Client, baseDir?: string): Promise<MigrationResult> {
  await applyPragmas(client);
  await ensureMigrationsTable(client);
  const files = listMigrationFiles(baseDir);
  const done = await client.execute(`SELECT id FROM ${MIGRATIONS_TABLE}`);
  const appliedIds = new Set(done.rows.map((row) => String(row.id)));
  const applied: string[] = [];
  const skipped: string[] = [];
  const dir = migrationsPath(baseDir);
  for (const file of files) {
    if (appliedIds.has(file)) {
      skipped.push(file);
      continue;
    }
    const sql = fs.readFileSync(path.join(dir, file), 'utf8');
    await applySqlTolerantly(client, sql);
    // OR IGNORE, not a plain INSERT: a second runner that got past the read above
    // (two first requests racing on a fresh file) must not fail the whole run with
    // UNIQUE constraint failed: __migrations.id.
    await client.execute({ sql: `INSERT OR IGNORE INTO ${MIGRATIONS_TABLE} (id, applied_at) VALUES (?, ?)`, args: [file, Date.now()] });
    applied.push(file);
  }
  return { applied, skipped };
}

/** True when the portfolio has no rows yet (first launch). */
export async function needsSeed(handle: DbHandle): Promise<boolean> {
  if (!(await tableExists(handle.client, 'site_settings'))) return true;
  if (!(await tableExists(handle.client, 'projects'))) return true;
  const settings = await handle.client.execute('SELECT COUNT(*) AS count FROM site_settings');
  const projects = await handle.client.execute('SELECT COUNT(*) AS count FROM projects');
  return Number(settings.rows[0]?.count ?? 0) === 0 || Number(projects.rows[0]?.count ?? 0) === 0;
}

/**
 * Bootstraps the database: pragmas, pending migrations, then an idempotent seed
 * when the portfolio is empty ([DB-2]).
 *
 * Concurrent callers are serialised per client: the first request on a fresh
 * file starts the work and everyone else awaits that same promise. Without this
 * two simultaneous first requests could both read "no migrations applied" and
 * race the runner (`SQLITE_CONSTRAINT_PRIMARYKEY: __migrations.id`) and the
 * first-launch seed.
 */
const inFlight = new WeakMap<Client, Promise<BootstrapResult>>();

export function ensureDatabaseReady(
  options: { baseDir?: string; forceSeed?: boolean; handle?: DbHandle } = {},
): Promise<BootstrapResult> {
  const handle = options.handle ?? getDb();
  const running = inFlight.get(handle.client);
  if (running) return running;
  const work = (async (): Promise<BootstrapResult> => {
    const migrations = await runMigrations(handle.client, options.baseDir);
    const shouldSeed = options.forceSeed === true || (await needsSeed(handle));
    const seeded = shouldSeed ? await seedStudioDatabase(handle.db) : null;
    if (migrations.applied.includes('0006_founder_and_content_origin.sql')) {
      await repairFounderProductionContent(handle.db);
    }
    return { migrations, seeded };
  })().finally(() => {
    inFlight.delete(handle.client);
  });
  inFlight.set(handle.client, work);
  return work;
}

/** `pnpm db:migrate` entry point. */
export async function migrateCli(): Promise<void> {
  const handle = getDb();
  const result = await runMigrations(handle.client);
  for (const file of result.applied) console.log('applied  ' + file);
  for (const file of result.skipped) console.log('up-to-date ' + file);
  console.log('db:migrate OK - ' + String(result.applied.length) + ' applied, ' + String(result.skipped.length) + ' already present');
}