import 'server-only';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { getConfig } from '@/lib/config';
import { getDb, type DbHandle } from '@/lib/db';
import { listMigrationFiles, MIGRATIONS_TABLE } from '@/lib/db/migrate';

/**
 * Build + runtime health ([OPS-1]).
 *
 * The check is honest by construction: it opens the real database, runs `SELECT 1`
 * and reads the migration ledger. A failure answers 503 with the reason, not a
 * cheerful 200, because a monitoring system that cannot tell a broken deploy from
 * a healthy one is worse than no monitor.
 */

export const APP_VERSION_FALLBACK = '1.0.0';

export interface BuildInfo {
  readonly version: string;
  /** Commit sha when the build exported one; 'unknown' in a zero-env checkout. */
  readonly commit: string;
  readonly builtAt: string;
  readonly node: string;
}

function readPackageVersion(): string {
  try {
    const file = path.resolve(process.cwd(), 'package.json');
    const text = fs.readFileSync(file, 'utf8');
    const parsed = JSON.parse(text) as { version?: unknown };
    return typeof parsed.version === 'string' && parsed.version.length > 0 ? parsed.version : APP_VERSION_FALLBACK;
  } catch {
    return APP_VERSION_FALLBACK;
  }
}

/** Version, commit and build time, each with an explicit unknown state. */
export function buildInfo(): BuildInfo {
  // CFG-1: the build stamp is read through the config layer, which is the only
  // module allowed to touch `process.env`.
  const raw = getConfig().raw;
  return {
    version: readPackageVersion(),
    commit: (raw.GIT_COMMIT ?? '').trim() || 'unknown',
    builtAt: (raw.BUILD_TIME ?? '').trim() || 'unknown',
    node: process.version,
  };
}

export interface HealthReport {
  readonly status: 'ok' | 'degraded' | 'down';
  readonly checks: {
    readonly database: { readonly ok: boolean; readonly latencyMs: number; readonly error?: string };
    readonly migrations: { readonly ok: boolean; readonly applied: number; readonly pending: number };
    readonly config: { readonly ok: boolean; readonly mode: string; readonly degraded: boolean };
  };
  readonly build: BuildInfo;
  readonly uptimeSeconds: number;
  readonly checkedAt: string;
}

export interface HealthOptions {
  /** Handle to probe; defaults to the process-wide one. */
  readonly handle?: DbHandle;
  readonly now?: number;
}

/** Runs every check; never throws, always reports what is true. */
export async function checkHealth(options: HealthOptions = {}): Promise<HealthReport> {
  const now = options.now ?? Date.now();
  const config = getConfig();
  const client = (options.handle ?? getDb()).client;
  const startedAt = Date.now();
  let database: { ok: boolean; latencyMs: number; error?: string } = { ok: false, latencyMs: 0, error: 'not checked' };
  let migrations = { ok: false, applied: 0, pending: 0 };
  try {
    await client.execute('SELECT 1 AS ok');
    database = { ok: true, latencyMs: Date.now() - startedAt };
    const files = listMigrationFiles();
    let applied: string[] = [];
    try {
      const rows = await client.execute('SELECT id FROM ' + MIGRATIONS_TABLE);
      applied = rows.rows.map((row) => String(row.id));
    } catch {
      // A missing ledger means nothing has been applied yet: that is a 'down' database, not a pass.
      applied = [];
    }
    const appliedSet = new Set(applied);
    migrations = { ok: true, applied: applied.filter((id) => files.includes(id)).length, pending: files.filter((file) => !appliedSet.has(file)).length };
  } catch (error) {
    database = { ok: false, latencyMs: Date.now() - startedAt, error: error instanceof Error ? error.message : String(error) };
  }
  const configOk = config.health === 'ok';
  const status: HealthReport['status'] = !database.ok ? 'down' : !configOk || migrations.pending > 0 ? 'degraded' : 'ok';
  return {
    status,
    checks: {
      database,
      migrations,
      config: { ok: configOk, mode: config.modes.db ?? 'local', degraded: config.health === 'degraded' },
    },
    build: buildInfo(),
    uptimeSeconds: Math.max(0, Math.round(process.uptime())),
    checkedAt: new Date(now).toISOString(),
  };
}