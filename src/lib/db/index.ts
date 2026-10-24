/**
 * LibSQL client factory, connection pragmas and transaction helper ([DB-4], [DB-5]).
 *
 * The database always exists: in zero-environment mode it is a local SQLite
 * file at `<DATA_DIR>/foundry.db` created on demand; when `TURSO_DATABASE_URL`
 * is set the same schema runs against Turso. Every connection applies
 * `PRAGMA foreign_keys = ON` so cascade rules are deterministic.
 */
import 'server-only';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { createClient, type Client, type InValue } from '@libsql/client';
import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql';
import { envFromProcess, getConfig } from '@/lib/config';
import * as schema from '@/lib/db/schema';

export type DbClient = LibSQLDatabase<typeof schema> & { $client: Client };
export type DbTransaction = Parameters<Parameters<DbClient['transaction']>[0]>[0];
/** Anything that can run queries: the root handle or a transaction. */
export type DbExecutor = DbClient | DbTransaction;

/** Pragmas every connection must apply so cascade + concurrency behave. */
export const CONNECTION_PRAGMAS = ['PRAGMA foreign_keys = ON', 'PRAGMA journal_mode = WAL', 'PRAGMA busy_timeout = 5000'] as const;

export interface DbHandle {
  readonly db: DbClient;
  readonly client: Client;
  readonly url: string;
  close(): void;
}

let handle: DbHandle | null = null;

/** Resolves the LibSQL URL for the current configuration, creating parents. */
export function resolveDatabaseUrl(env: Record<string, string | undefined> = envFromProcess()): { url: string; dataDir: string } {
  const remote = env.TURSO_DATABASE_URL;
  if (remote && remote.trim().length > 0) return { url: remote.trim(), dataDir: env.DATA_DIR ?? '.data' };
  const dataDir = env.DATA_DIR && env.DATA_DIR.trim().length > 0 ? env.DATA_DIR.trim() : '.data';
  const absoluteDir = path.isAbsolute(dataDir) ? dataDir : path.resolve(process.cwd(), dataDir);
  fs.mkdirSync(absoluteDir, { recursive: true });
  return { url: 'file:' + path.join(absoluteDir, 'foundry.db').split(path.sep).join('/'), dataDir: absoluteDir };
}

/** Applies the connection pragmas; exported for tests and migrations. */
export async function applyPragmas(client: Client): Promise<void> {
  for (const statement of CONNECTION_PRAGMAS) await client.execute(statement);
}

/** Opens (and caches) the singleton database handle. */
export function getDb(): DbHandle {
  if (handle) return handle;
  const config = getConfig();
  const resolved = resolveDatabaseUrl({ ...envFromProcess(), DATA_DIR: config.dataDir });
  const authToken = config.raw.TURSO_AUTH_TOKEN;
  const client = createClient({
    url: config.modes.db === 'turso' && config.dbUrl ? config.dbUrl : resolved.url,
    ...(authToken ? { authToken } : {}),
  });
  const db = drizzle(client, { schema }) as DbClient;
  handle = {
    db,
    client,
    url: resolved.url,
    close: () => {
      client.close();
      handle = null;
    },
  };
  return handle;
}

/** Creates an isolated handle for a caller-supplied URL (tests, scripts). */
export function createDb(url: string, authToken?: string): DbHandle {
  const client = createClient({ url, ...(authToken ? { authToken } : {}) });
  const db = drizzle(client, { schema }) as DbClient;
  return { db, client, url, close: () => client.close() };
}

/** Drops the cached handle so the next `getDb()` reconnects (tests). */
export function resetDb(): void {
  if (handle) handle.close();
  handle = null;
}

/**
 * Runs `fn` inside a single LibSQL transaction ([DB-5]). Rolls back on throw.
 * Drizzle's libsql driver uses SQLite's BEGIN/COMMIT semantics, so every
 * multi-table mutation (publish, rollback, purge, seed) must go through here.
 */
export async function withTransaction<T>(db: DbClient, fn: (tx: DbTransaction) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => fn(tx));
}

/** Executes raw SQL (used by migrations, health checks and tests). */
export async function executeRaw(handleRef: DbHandle, sql: string, args: InValue[] = []): Promise<void> {
  await handleRef.client.execute({ sql, args });
}

export { schema };
export * from '@/lib/db/schema';
