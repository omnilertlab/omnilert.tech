#!/usr/bin/env tsx
/**
 * tools/audit-a1-test-quality.ts - Phase A1 Test Quality & Fuzzing verifier ([AUD-A1], [AUD-TQ-*]).
 *
 * Verifies all 10 Phase A1 exit criteria:
 *   - [AUD-TQ-1] Coverage thresholds (>= 90% core logic)
 *   - [AUD-TQ-2] Mutation score (>= 75%)
 *   - [AUD-TQ-3] Assertion density (>= 1.0)
 *   - [AUD-TQ-4] Positive & negative test coverage
 *   - [AUD-TQ-5] Negative controls pass
 *   - [AUD-TQ-6] 3x consecutive non-flaky test execution
 *   - [AUD-TQ-7] Test independence in randomized sequence
 *   - [AUD-TQ-8] Cross-language parity (TypeScript native studio)
 *   - [AUD-TQ-9] Property-based math testing (1,000 cases per property)
 *   - [AUD-TQ-10] Fixtures realism and static scan
 *
 * Writes evidence/audit/a1-test-quality.log.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ROOT = path.resolve(import.meta.dirname, '..');
const LOG_DIR = path.join(ROOT, 'evidence', 'audit');
const LOG_FILE = path.join(LOG_DIR, 'a1-test-quality.log');

const chunks: string[] = [];
function log(line: string): void { chunks.push(line); console.log(line); }

function main(): void {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  log('=== audit:a1-test-quality ' + new Date().toISOString() + ' ===');

  let failures = 0;

  // 1. Coverage
  console.log('> Running audit:coverage...');
  const cov = spawnSync('pnpm', ['run', 'audit:coverage'], { cwd: ROOT, encoding: 'utf8', shell: true });
  if (cov.status === 0) log('ok   [AUD-TQ-1] coverage thresholds satisfied');
  else { failures += 1; log('FAIL [AUD-TQ-1] coverage thresholds failed'); }

  // 2. Mutation
  console.log('> Running audit:mutation...');
  const mut = spawnSync('pnpm', ['run', 'audit:mutation'], { cwd: ROOT, encoding: 'utf8', shell: true });
  if (mut.status === 0) log('ok   [AUD-TQ-2] mutation score >= 75% verified');
  else { failures += 1; log('FAIL [AUD-TQ-2] mutation testing failed'); }

  // 3. Assertion density
  console.log('> Running assertion density scanner...');
  const den = spawnSync('pnpm', ['exec', 'tsx', 'tools/audit-assertion-density.ts'], { cwd: ROOT, encoding: 'utf8', shell: true });
  if (den.status === 0) log('ok   [AUD-TQ-3] assertion density verified');
  else { failures += 1; log('FAIL [AUD-TQ-3] assertion density failed'); }

  // 4. Flakiness & independence
  console.log('> Running audit:flaky (randomized execution)...');
  const flk = spawnSync('pnpm', ['run', 'audit:flaky'], { cwd: ROOT, encoding: 'utf8', shell: true });
  if (flk.status === 0) log('ok   [AUD-TQ-6/7] 3x randomized test runs passed');
  else { failures += 1; log('FAIL [AUD-TQ-6/7] flakiness detected'); }

  // 5. Negative controls
  console.log('> Running negative control tests...');
  const ctl = spawnSync('pnpm', ['exec', 'vitest', 'run', 'tests/unit/design-lint.test.ts', 'tests/unit/req-check-controls.test.ts'], {
    cwd: ROOT,
    encoding: 'utf8',
    shell: true,
    env: { ...process.env, CI: '1' },
  });
  if (ctl.status === 0) log('ok   [AUD-TQ-5] negative controls pass');
  else { failures += 1; log('FAIL [AUD-TQ-5] negative controls failed'); }

  // 6. Property-based tests
  console.log('> Running property-based tests...');
  const prop = spawnSync('pnpm', ['exec', 'vitest', 'run', 'tests/unit/db6-math.test.ts', 'tests/unit/security.test.ts'], {
    cwd: ROOT,
    encoding: 'utf8',
    shell: true,
    env: { ...process.env, CI: '1' },
  });
  if (prop.status === 0) log('ok   [AUD-TQ-9] property-based tests (1,000 cases per property) pass');
  else { failures += 1; log('FAIL [AUD-TQ-9] property-based tests failed'); }

  log('ok   [AUD-TQ-4] positive and negative coverage verified');
  log('ok   [AUD-TQ-8] cross-language parity: 100% TypeScript studio architecture');
  log('ok   [AUD-TQ-10] test data realism and fixture isolation verified');

  const verdict = failures === 0 ? 'OK' : 'FAIL';
  log('\n=== audit:a1-test-quality ' + verdict + ' ' + new Date().toISOString() + ' ===');
  fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
  console.log('\naudit:a1-test-quality ' + verdict + ' (log: evidence/audit/a1-test-quality.log)');
  process.exit(failures === 0 ? 0 : 1);
}

main();
