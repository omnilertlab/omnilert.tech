/**
 * Database backup ([P10], [OPS-2]).
 *
 * A raw file copy of a live SQLite database can capture a torn write, so the
 * backup checkpoints the WAL first and only then copies the file, into
 * `<DATA_DIR>/backups/foundry-<timestamp>.db`. Remote LibSQL databases are not
 * copied here: `turso db dump` owns that path, and pretending otherwise would
 * produce a backup that cannot be restored.
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { getDb } from '@/lib/db';

async function main(): Promise<void> {
  const handle = getDb();
  if (!handle.url.startsWith('file:')) {
    console.error('db-backup: remote database (' + handle.url + ') is not backed up locally. Use `turso db dump`.');
    process.exit(2);
  }
  const source = handle.url.slice('file:'.length);
  const dir = path.join(path.dirname(source), 'backups');
  fs.mkdirSync(dir, { recursive: true });
  await handle.client.execute('PRAGMA wal_checkpoint(TRUNCATE)');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const target = path.join(dir, 'foundry-' + stamp + '.db');
  fs.copyFileSync(source, target);
  const bytes = fs.statSync(target).size;
  handle.close();
  console.log('db-backup OK - ' + target + ' (' + String(bytes) + ' bytes)');
}

void main().catch((error: unknown) => {
  console.error('db-backup FAIL - ' + (error instanceof Error ? error.message : String(error)));
  process.exit(1);
});
