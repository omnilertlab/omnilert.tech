#!/usr/bin/env tsx
/**
 * tools/audit-flaky.ts - randomized order test repetition ([AUD-TQ-6], [AUD-TQ-7], [VER-8]).
 *
 * Executes unit test suite across 3 iterations in randomized order to assert
 * 100% deterministic, non-flaky outcomes.
 *
 * Writes evidence/audit/flaky.log.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ROOT = path.resolve(import.meta.dirname, '..');
const LOG_DIR = path.join(ROOT, 'evidence', 'audit');
const LOG_FILE = path.join(LOG_DIR, 'flaky.log');

const chunks: string[] = [];
function log(line: string): void { chunks.push(line); console.log(line); }

function main(): void {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  log('=== audit:flaky ' + new Date().toISOString() + ' ===');

  let failed = false;
  for (let round = 1; round <= 3; round += 1) {
    console.log('> Iteration ' + round + '/3 (randomized sequence)...');
    const res = spawnSync('pnpm', ['exec', 'vitest', 'run', 'tests/unit', '--sequence.shuffle'], {
      cwd: ROOT,
      encoding: 'utf8',
      shell: true,
      env: { ...process.env, CI: '1' },
    });
    if (res.status === 0) {
      log('ok   iteration ' + round + ' passed');
    } else {
      failed = true;
      log('FAIL iteration ' + round + ' failed');
      chunks.push((res.stdout ?? '') + (res.stderr ?? ''));
      break;
    }
  }

  log('\n=== audit:flaky ' + (failed ? 'FAIL' : 'OK') + ' ' + new Date().toISOString() + ' ===');
  fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
  console.log('\naudit:flaky ' + (failed ? 'FAIL' : 'OK') + ' (log: evidence/audit/flaky.log)');
  process.exit(failed ? 1 : 0);
}

main();
