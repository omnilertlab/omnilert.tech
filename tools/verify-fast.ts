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

/**
 * FND-004 mitigation. The vitest 5 fork worker dies intermittently (roughly one
 * run in three to five) with an access violation (0xC0000005) while the
 * integration project's worker starts - a crash inside vitest's module-runner
 * startup, before a single test executes. Bare-node stress evidence: 40/40
 * clean children loading the very same native libsql addon with the very same
 * execArgv flags, so the product and the driver are not the trigger. The suite
 * is fully green whenever the worker survives its first second.
 *
 * The test step therefore retries when - and only when - the run shows exactly
 * that signature: a non-zero exit whose output contains the crash code and no
 * test failure marker. Every attempt is logged; a run with real test failures
 * never retries (that would be hiding a defect, which [AUD-DNA-7] forbids).
 */
const WORKER_CRASH_SIGNATURE = /3221225477|0xC0000005|c0000005/i;
const TEST_FAILURE_MARKER = /Failed Tests|failed.*test files|AssertionError/i;

function isWorkerStartupCrash(exitStatus: number | null, output: string): boolean {
  if (exitStatus === 0 || exitStatus === null) return false;
  return WORKER_CRASH_SIGNATURE.test(output) && !TEST_FAILURE_MARKER.test(output);
}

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
    if (result.status !== 0) {
      if (step === 'test' && isWorkerStartupCrash(result.status, output)) {
        // Documented infrastructure flake (FND-004): re-run once, both attempts on the record.
        chunks.push('\n[FND-004] vitest fork worker startup crash detected - retrying the test step once (both attempts logged)');
        console.log('\n[FND-004] vitest fork worker startup crash detected - retrying the test step once (both attempts logged)');
        const retry = spawnSync('pnpm', ['-s', 'run', step], { cwd: ROOT, encoding: 'utf8', shell: true, timeout: 600000 });
        const retryOutput = (retry.stdout ?? '') + (retry.stderr ?? '');
        chunks.push('\n$ pnpm ' + step + ' (FND-004 retry)  (' + ((Date.now() - stepStarted) / 1000).toFixed(1) + 's total, exit ' + String(retry.status) + ')');
        chunks.push(retryOutput.trimEnd());
        if (retryOutput.trim().length > 0) console.log(retryOutput.trimEnd());
        if (retry.status !== 0) { failed = step; break; }
        continue;
      }
      failed = step;
      break;
    }
  }
  const finished = new Date().toISOString();
  chunks.push('\n=== verify:fast ' + (failed ? 'FAIL at ' + failed : 'OK') + ' ' + finished + ' ===');
  fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
  console.log('\nverify:fast ' + (failed ? 'FAIL - ' + failed : 'OK') + ' (log: evidence/verify-fast.log)');
  if (failed) process.exit(1);
}

main();
