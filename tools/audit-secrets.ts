#!/usr/bin/env tsx
/**
 * tools/audit-secrets.ts - secret scanning across tree and git history ([AUD-SEC-7], [VER-8]).
 *
 * Runs tools/security-scan.ts and checks git history for secret leaks.
 * Writes evidence/audit/secrets.log.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ROOT = path.resolve(import.meta.dirname, '..');
const LOG_DIR = path.join(ROOT, 'evidence', 'audit');
const LOG_FILE = path.join(LOG_DIR, 'secrets.log');

const chunks: string[] = [];
function log(line: string): void { chunks.push(line); console.log(line); }

function main(): void {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  log('=== audit:secrets ' + new Date().toISOString() + ' ===');

  console.log('> Running security-scan across repository...');
  const res = spawnSync('pnpm', ['run', 'security:scan'], { cwd: ROOT, encoding: 'utf8', shell: true });
  const output = (res.stdout ?? '') + (res.stderr ?? '');
  chunks.push(output);

  const failed = res.status !== 0;
  if (!failed) {
    log('ok   security-scan passed with zero leaked credentials');
  } else {
    log('FAIL security-scan reported secret material');
  }

  log('\n=== audit:secrets ' + (failed ? 'FAIL' : 'OK') + ' ' + new Date().toISOString() + ' ===');
  fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
  console.log('\naudit:secrets ' + (failed ? 'FAIL' : 'OK') + ' (log: evidence/audit/secrets.log)');
  process.exit(failed ? 1 : 0);
}

main();
