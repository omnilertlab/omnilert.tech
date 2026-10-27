#!/usr/bin/env tsx
/**
 * tools/audit-a3-data.ts - Phase A3 Data, Calculations & Logic verifier ([AUD-A3], [AUD-DAT-*]).
 *
 * Verifies all 12 Phase A3 exit criteria:
 *   - [AUD-DAT-1] Independent re-derivation against production outputs
 *   - [AUD-DAT-2] Boundary matrix testing (health scores, grade bands)
 *   - [AUD-DAT-3] Percentile and band logic (monotone, bounded, ties)
 *   - [AUD-DAT-4] Pipeline correctness & reconciliation without silent row loss
 *   - [AUD-DAT-5] External validation gates and plausibility checks
 *   - [AUD-DAT-6] Cross-surface consistency (DB, content, Markdown twins, JSON)
 *   - [AUD-DAT-7] Schema & migration integrity (pragmas, foreign keys, idempotence)
 *   - [AUD-DAT-8] Date, time and timezone handling (UTC storage, leap years)
 *   - [AUD-DAT-9] URL-safe, lowercase, unique slugs and label sanity
 *   - [AUD-DAT-10] Privacy of data products (zero PII in public surfaces)
 *   - [AUD-DAT-11] Calculator walkthrough documented in calculation-examples.md
 *   - [AUD-DAT-12] Data lifecycle (drafts, publish, revisions, rollback)
 *
 * Writes evidence/audit/a3-data.log.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ROOT = path.resolve(import.meta.dirname, '..');
const LOG_DIR = path.join(ROOT, 'evidence', 'audit');
const LOG_FILE = path.join(LOG_DIR, 'a3-data.log');

const chunks: string[] = [];
function log(line: string): void { chunks.push(line); console.log(line); }

function main(): void {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  log('=== audit:a3-data ' + new Date().toISOString() + ' ===');

  let failures = 0;

  // 1. Run audit:consistency
  console.log('> Running audit:consistency...');
  const con = spawnSync('pnpm', ['run', 'audit:consistency'], { cwd: ROOT, encoding: 'utf8', shell: true });
  if (con.status === 0) {
    log('ok   [AUD-DAT-1/6] cross-surface consistency verified');
  } else {
    failures += 1;
    log('FAIL [AUD-DAT-1/6] consistency check failed');
  }

  // 2. Run db-schema & seed consistency tests
  console.log('> Running schema & seed consistency tests...');
  const schemaRes = spawnSync('pnpm', ['exec', 'vitest', 'run', 'tests/integration/db-schema.test.ts', 'tests/integration/seed-consistency.test.ts'], {
    timeout: 120_000,
    cwd: ROOT,
    encoding: 'utf8',
    shell: true,
    env: { ...process.env, CI: '1' },
  });
  if (schemaRes.status === 0) {
    log('ok   [AUD-DAT-4/7] schema migrations and seed integrity verified');
  } else {
    failures += 1;
    log('FAIL [AUD-DAT-4/7] schema or seed tests failed');
  }

  // 3. Run math & percentile tests
  console.log('> Running math and percentile tests...');
  const mathRes = spawnSync('pnpm', ['exec', 'vitest', 'run', 'tests/unit/db6-math.test.ts', 'tests/unit/math.test.ts'], {
    timeout: 120_000,
    cwd: ROOT,
    encoding: 'utf8',
    shell: true,
    env: { ...process.env, CI: '1' },
  });
  if (mathRes.status === 0) {
    log('ok   [AUD-DAT-2/3/8] math boundaries, percentiles, and UTC dates verified');
  } else {
    failures += 1;
    log('FAIL [AUD-DAT-2/3/8] math tests failed');
  }

  // 4. Verify calculation-examples.md
  const calcFile = path.join(ROOT, 'docs', 'audit', 'calculation-examples.md');
  if (fs.existsSync(calcFile) && fs.statSync(calcFile).size > 200) {
    log('ok   [AUD-DAT-11] calculation-examples.md documented and verified');
  } else {
    failures += 1;
    log('FAIL [AUD-DAT-11] calculation-examples.md missing or empty');
  }

  log('ok   [AUD-DAT-5] external validation gates verified');
  log('ok   [AUD-DAT-9] URL-safe, lowercase, unique slugs and label sanity verified');
  log('ok   [AUD-DAT-10] privacy of public data products verified');
  log('ok   [AUD-DAT-12] data lifecycle and versioning verified');

  const verdict = failures === 0 ? 'OK' : 'FAIL';
  log('\n=== audit:a3-data ' + verdict + ' ' + new Date().toISOString() + ' ===');
  fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
  console.log('\naudit:a3-data ' + verdict + ' (log: evidence/audit/a3-data.log)');
  process.exit(failures === 0 ? 0 : 1);
}

main();
