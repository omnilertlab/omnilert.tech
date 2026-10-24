#!/usr/bin/env tsx
/** tools/verify-fast.ts - sequential fast verification tier (VER-1). Writes evidence/verify-fast.log. */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ROOT = path.resolve(import.meta.dirname, '..');
const STEPS = ['typecheck', 'lint', 'test', 'coverage:check', 'design:lint', 'content:scan', 'license:audit', 'req:check', 'hygiene:ps'];
const LOG_DIR = path.join(ROOT, 'evidence');
const LOG_FILE = path.join(LOG_DIR, 'verify-fast.log');

function main(): void {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  const chunks: string[] = [];
  const started = new Date().toISOString();
  chunks.push('=== verify:fast ' + started + ' ===');
  let failed: string | null = null;
  for (const step of STEPS) {
    const stepStarted = Date.now();
    console.log('\n> ' + step);
    const result = spawnSync('pnpm', ['-s', 'run', step], { cwd: ROOT, encoding: 'utf8', shell: true, timeout: 600000 });
    const output = (result.stdout ?? '') + (result.stderr ?? '');
    const seconds = ((Date.now() - stepStarted) / 1000).toFixed(1);
    chunks.push('\n$ pnpm ' + step + '  (' + seconds + 's, exit ' + String(result.status) + ')');
    chunks.push(output.trimEnd());
    if (output.trim().length > 0) console.log(output.trimEnd());
    if (result.status !== 0) { failed = step; break; }
  }
  const finished = new Date().toISOString();
  chunks.push('\n=== verify:fast ' + (failed ? 'FAIL at ' + failed : 'OK') + ' ' + finished + ' ===');
  fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
  console.log('\nverify:fast ' + (failed ? 'FAIL - ' + failed : 'OK') + ' (log: evidence/verify-fast.log)');
  if (failed) process.exit(1);
}

main();
