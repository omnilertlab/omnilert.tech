/**
 * Database restore ([P10], [OPS-2]).
 *
 * Always keeps the current database: the file being replaced is renamed to
 * `foundry-before-restore-<timestamp>.db` first, so a restore is itself
 * reversible. Pass a specific backup path, or omit it to use the newest backup.
 *
 * This script deliberately never opens a database connection: on Windows a
 * handle of our own is enough to make the rename fail, so the path is resolved
 * the same way the application resolves it and then only the filesystem is
 * touched.
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { resolveDatabaseUrl } from '@/lib/db';

function newestBackup(dir: string): string | null {
  if (!fs.existsSync(dir)) return null;
  const files = fs
    .readdirSync(dir)
    .filter((name) => name.startsWith('foundry-') && name.endsWith('.db'))
    .map((name) => path.join(dir, name))
    .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  return files[0] ?? null;
}

/** Windows releases a closed handle a moment later; a retry beats a false failure. */
function renameWithRetry(from: string, to: string): void {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    try {
      fs.renameSync(from, to);
      return;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== 'EBUSY' && code !== 'EPERM') throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
    }
  }
  fs.renameSync(from, to);
}

function main(): void {
  const resolved = resolveDatabaseUrl();
  if (!resolved.url.startsWith('file:')) {
    console.error('db-restore: remote database (' + resolved.url + ') is not restored locally.');
    process.exit(2);
  }
  const current = resolved.url.slice('file:'.length);
  const dir = path.join(path.dirname(current), 'backups');
  const chosen = process.argv[2] ?? newestBackup(dir);
  if (!chosen) {
    console.error('db-restore FAIL - no backup found in ' + dir);
    process.exit(1);
  }
  if (!fs.existsSync(chosen)) {
    console.error('db-restore FAIL - backup not found: ' + chosen);
    process.exit(1);
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const safety = path.join(path.dirname(current), 'foundry-before-restore-' + stamp + '.db');
  if (fs.existsSync(current)) renameWithRetry(current, safety);
  for (const sidecar of ['-wal', '-shm']) {
    const file = current + sidecar;
    if (fs.existsSync(file)) fs.rmSync(file);
  }
  fs.copyFileSync(chosen, current);
  console.log('db-restore OK - ' + chosen + ' -> ' + current);
  console.log('db-restore OK - previous database kept at ' + safety);
}

try {
  main();
} catch (error: unknown) {
  console.error('db-restore FAIL - ' + (error instanceof Error ? error.message : String(error)));
  process.exit(1);
}
