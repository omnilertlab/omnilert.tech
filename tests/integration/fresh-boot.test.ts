import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { applyPragmas, createDb, getDb, resetDb, type DbHandle } from '@/lib/db';
import {
  ensureDatabaseReady,
  listMigrationFiles,
  MIGRATIONS_TABLE,
  needsSeed,
  runMigrations,
} from '@/lib/db/migrate';
import { resetBootstrap } from '@/lib/db/bootstrap';
import { getConfig, resetConfigCache } from '@/lib/config';
import { seededOwnerEmail } from '@/lib/seed';
import { defaultOwnerEmail } from '@/lib/seed/studio-profile';
import { findUserByEmail } from '@/lib/auth/service';
import { jsonRequest, pointRuntimeAt, withCookieJar } from './auth-route-harness';

/**
 * Fresh-clone first boot ([DB-2], [CFG-7], [SEC-2]).
 *
 * Four separate defects were found by running the real app on an empty
 * `.data/` folder; each one has a test here that starts from a directory with no
 * database at all and walks the real handler:
 *   1. an in-place edit to 0000_init.sql never reached existing databases,
 *   2. route handlers did not bootstrap, so the first request hit "no such table",
 *   3. two simultaneous first requests raced the migration insert,
 *   4. the seeded owner address disagreed with the configured ADMIN_EMAIL.
 */

let tmpDir: string;
const handles: DbHandle[] = [];

function freshDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-boot-'));
}

function track(handle: DbHandle): DbHandle {
  handles.push(handle);
  return handle;
}

function cleanup(dir: string): void {
  // Windows LibSQL may hold the WAL handle briefly; cleanup is best-effort.
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    // The OS reclaims the temp directory.
  }
}

beforeEach(() => {
  tmpDir = freshDir();
  pointRuntimeAt(tmpDir);
  resetConfigCache();
  resetDb();
  resetBootstrap();
});

afterEach(() => {
  for (const handle of handles.splice(0)) {
    try {
      handle.close();
    } catch {
      // A failed close must not mask the assertion that already ran.
    }
  }
  resetDb();
  resetBootstrap();
  resetConfigCache();
  cleanup(tmpDir);
  vi.resetModules();
});

describe('DB-2: a fresh data directory bootstraps', () => {
  it('creates the schema, seeds the studio and records every migration once', async () => {
    const first = await ensureDatabaseReady();
    expect(first.migrations.applied).toEqual(listMigrationFiles());
    expect(first.seeded).not.toBeNull();

    const second = await ensureDatabaseReady();
    expect(second.migrations.applied).toEqual([]);
    expect(second.migrations.skipped).toEqual(listMigrationFiles());
    expect(second.seeded).toBeNull();

    const rows = await getDb().client.execute('SELECT COUNT(*) AS count FROM ' + MIGRATIONS_TABLE);
    expect(Number(rows.rows[0]?.count)).toBe(listMigrationFiles().length);
  });

  it('survives concurrent first requests: one row per migration, no throw', async () => {
    // Defect 3: two simultaneous first requests both ran the runner and the loser
    // died with UNIQUE constraint failed: __migrations.id.
    const results = await Promise.all(
      Array.from({ length: 8 }, () => ensureDatabaseReady()),
    );
    expect(results).toHaveLength(8);
    const rows = await getDb().client.execute('SELECT id, COUNT(*) AS count FROM ' + MIGRATIONS_TABLE + ' GROUP BY id');
    expect(rows.rows).toHaveLength(listMigrationFiles().length);
    for (const row of rows.rows) expect(Number(row.count)).toBe(1);
    const projects = await getDb().client.execute('SELECT COUNT(*) AS count FROM projects');
    expect(Number(projects.rows[0]?.count)).toBeGreaterThan(0);
  });

  it('renders the homepage data as the very first request on an empty database', async () => {
    await withCookieJar({}, async () => {
      const { default: HomePage } = await import('@/app/(public)/page');
      (globalThis as unknown as { React?: unknown }).React = { createElement };
      const page = await HomePage();
      expect(page).not.toBeNull();
    });
    const tables = await getDb().client.execute("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'analytics_rollups'");
    expect(tables.rows).toHaveLength(1);
  });

  it('answers the dev quick-login as the very first request, before any page load', async () => {
    // Defect 2: the route never called ensureDatabaseReady(), so a fresh clone
    // whose first request was a sign-in returned 500 "no such table: users".
    const route = await withCookieJar({}, () => import('@/app/api/auth/dev-login/route'));
    const response = await route.POST(
      jsonRequest('/api/auth/dev-login', {}, {
        // A same-origin XHR, exactly what the login button sends.
        headers: { origin: 'http://localhost:3000', host: 'localhost:3000', 'x-requested-with': 'XMLHttpRequest' },
      }),
    );
    const body = (await response.json()) as { ok?: boolean; role?: string };
    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.role).toBe('owner');
    // The session it issued belongs to the configured owner account.
    const owner = await findUserByEmail(getDb().db, getConfig().raw.ADMIN_EMAIL);
    expect(owner?.role).toBe('owner');
  });

  it('answers /api/auth/session as the very first request', async () => {
    const route = await withCookieJar({}, () => import('@/app/api/auth/session/route'));
    const response = await route.GET();
    // No cookie yet, so the answer is the documented 401 - never a database error.
    expect(response.status).toBe(401);
    expect(((await response.json()) as { error: string }).error).toBe('unauthenticated');

    // The request bootstrapped the database even though no page ran first.
    const tables = await getDb().client.execute("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'users'");
    expect(tables.rows).toHaveLength(1);
  });

  it('answers the admin review route as the very first request without a 500', async () => {
    const route = await withCookieJar({}, () => import('@/app/api/v1/admin/proposals/[id]/approve/route'));
    const response = await route.POST(
      new Request('http://localhost:3000/api/v1/admin/proposals/prop_missing/approve', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      }),
      { params: Promise.resolve({ id: 'prop_missing' }) },
    );
    // Unauthenticated (401) or refused before auth (403 CSRF): never a database error.
    expect([401, 403]).toContain(response.status);
    const tables = await getDb().client.execute("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'pending_proposals'");
    expect(tables.rows).toHaveLength(1);
  });

  it('seeds the owner at the configured ADMIN_EMAIL with no option passed', async () => {
    // Defect 4: the seed composed 'owner@' + the studio domain while config
    // defaulted ADMIN_EMAIL elsewhere, so the quick-login found no account.
    // This is the DEFAULT path: nothing overrides the owner address here.
    await ensureDatabaseReady();
    const configured = getConfig().raw.ADMIN_EMAIL;
    expect(seededOwnerEmail()).toBe(configured);
    // The address comes from the seed module, not a second literal in config.
    expect(configured).toBe(defaultOwnerEmail());
    const rows = await getDb().client.execute('SELECT email, role FROM users ORDER BY email');
    const emails = rows.rows.map((row) => String(row.email));
    expect(emails).toContain(configured);
    expect(emails).not.toContain('owner@atelier-foundry.local');
    const user = await findUserByEmail(getDb().db, configured);
    expect(user).not.toBeNull();
    expect(user?.role).toBe('owner');
  });
});

describe('DB-2: an existing database upgrades', () => {
  async function freshHandle(dir: string, name = 'foundry.db'): Promise<DbHandle> {
    const created = createDb('file:' + path.join(dir, name).replace(/\\/g, '/'));
    await applyPragmas(created.client);
    return track(created);
  }

  function migrationsDirWith(transform: (sql: string) => string, only?: string[]): string {
    const dir = path.join(tmpDir, 'migrations');
    fs.mkdirSync(dir, { recursive: true });
    const shipping = path.resolve(process.cwd(), 'drizzle');
    for (const file of fs.readdirSync(shipping)) {
      if (!file.endsWith('.sql')) continue;
      if (only && !only.includes(file)) continue;
      const sql = fs.readFileSync(path.join(shipping, file), 'utf8');
      fs.writeFileSync(path.join(dir, file), transform(sql), 'utf8');
    }
    return dir;
  }

  it('applies a pre-P4 database and repairs the missing column from 0001', async () => {
    // Defect 1: 0000_init.sql was edited in place, so a database created before
    // that edit kept the old table shape forever. This database is such a
    // database: 0000 without users.recovery_codes_json, already recorded.
    const dir = migrationsDirWith(
      (sql) => sql.replace(/\s*"recovery_codes_json" text NOT NULL DEFAULT '\[\]',/, ''),
      ['0000_init.sql'],
    );
    const handle = await freshHandle(freshDir(), 'legacy.db');
    const applied = await runMigrations(handle.client, dir);
    expect(applied.applied).toEqual(['0000_init.sql']);
    const before = await handle.client.execute('PRAGMA table_info(users)');
    expect(before.rows.map((row) => String(row.name))).not.toContain('recovery_codes_json');

    const shipping = path.resolve(process.cwd(), 'drizzle');
    const upgraded = await runMigrations(handle.client, shipping);
    expect(upgraded.applied).toContain('0001_ai_and_schema_repair.sql');
    const after = await handle.client.execute('PRAGMA table_info(users)');
    expect(after.rows.map((row) => String(row.name))).toContain('recovery_codes_json');
  });

  it('ends at the schema shape even when 0000 runs alone first', async () => {
    const handle = await freshHandle(freshDir(), 'resume.db');
    const shipping = path.resolve(process.cwd(), 'drizzle');
    await runMigrations(handle.client, migrationsDirWith((sql) => sql, ['0000_init.sql']));
    await runMigrations(handle.client, shipping);

    const expected: string[] = [];
    const tables = await handle.client.execute("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name");
    for (const entry of tables.rows) {
      const table = String(entry.name);
      if (table.startsWith('sqlite_') || table.startsWith('__')) continue;
      const info = await handle.client.execute('PRAGMA table_info("' + table + '")');
      expected.push(table + ':' + info.rows.map((row) => String(row.name)).join(','));
    }
    expect(expected).toEqual(expectedAfterMigrations);
  });

  it('is idempotent on a database that is already current', async () => {
    const handle = await freshHandle(freshDir(), 'current.db');
    const first = await runMigrations(handle.client);
    const second = await runMigrations(handle.client);
    expect(first.applied).toEqual(listMigrationFiles());
    expect(second.applied).toEqual([]);
    expect(second.skipped).toEqual(listMigrationFiles());
    expect(await needsSeed(handle)).toBe(true);
  });
});

/** Schema shape produced by applying every migration to an empty database. */
const expectedAfterMigrations: string[] = [];

beforeAll(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-shape-'));
  const handle = createDb('file:' + path.join(dir, 'shape.db').replace(/\\/g, '/'));
  try {
    await applyPragmas(handle.client);
    await runMigrations(handle.client);
    const tables = await handle.client.execute("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name");
    for (const entry of tables.rows) {
      const table = String(entry.name);
      if (table.startsWith('sqlite_') || table.startsWith('__')) continue;
      const info = await handle.client.execute('PRAGMA table_info("' + table + '")');
      expectedAfterMigrations.push(table + ':' + info.rows.map((row) => String(row.name)).join(','));
    }
  } finally {
    try {
      handle.close();
    } catch {
      // best-effort
    }
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // best-effort
    }
  }
});