/**
 * Shared harness for the P3 service integration tests.
 *
 * Every test gets a throwaway SQLite file under the OS temp directory (never the
 * repository `.data/` folder), migrated with the real checked-in SQL and seeded
 * with the studio profile. The clock is frozen so audit timestamps, revisions and
 * schedules are deterministic.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { applyPragmas, createDb, type DbHandle } from '@/lib/db/index';
import { runMigrations } from '@/lib/db/migrate';
import type { DbClient } from '@/lib/db';
import { createServiceContext, type ServiceContext } from '@/lib/services/context';

export interface Harness {
  readonly dir: string;
  readonly handle: DbHandle;
  readonly db: DbClient;
  readonly context: ServiceContext;
  /** Advance/set the injected clock. */
  setNow(ms: number): void;
  /** Collects tags passed to `invalidate`, so tests can assert invalidation. */
  readonly invalidated: string[];
  close(): void;
}

/** Frozen deterministic clock start: 2026-01-15T09:00:00Z. */
export const CLOCK_START = Date.UTC(2026, 0, 15, 9, 0, 0);

/** Creates an isolated, migrated database and a service context over it. */
export async function createHarness(options: { actorLabel?: string } = {}): Promise<Harness> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-services-'));
  const url = 'file:' + path.join(dir, 'foundry.db').split(path.sep).join('/');
  const handle = createDb(url);
  await applyPragmas(handle.client);
  await runMigrations(handle.client);
  let now = CLOCK_START;
  const invalidated: string[] = [];
  const context = createServiceContext(handle.db, {
    clock: () => new Date(now),
    actor: { type: 'user', id: 'usr_owner', label: options.actorLabel ?? 'owner@studio.test' },
    invalidate: async (tags) => {
      for (const tag of tags) invalidated.push(tag);
    },
  });
  return {
    dir,
    handle,
    db: handle.db,
    context,
    setNow(ms: number) {
      now = ms;
    },
    invalidated,
    close() {
      handle.close();
      try {
        fs.rmSync(dir, { recursive: true, force: true });
      } catch {
        // Windows keeps the LibSQL file handle alive after close(); the temp
        // directory is reclaimed by the OS, and cleanup must never fail a test.
      }
    },
  };
}

/** Minimal valid project payload for the service tests. */
export function projectInput(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    slug: 'test-project',
    name: 'Test Project',
    tagline: 'A project used by the service tests',
    summary: 'Summary',
    status: 'in_development',
    visibility: 'public',
    ...overrides,
  };
}
