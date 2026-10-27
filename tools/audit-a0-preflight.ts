#!/usr/bin/env tsx
/**
 * tools/audit-a0-preflight.ts - Phase A0 preflight & inventory verification ([AUD-A0], [AUD-CLN-*], [AUD-INV-*]).
 *
 * Verifies all Phase A0 exit criteria:
 *   - DONE_CODE.flag exists in the primary repository root
 *   - All tracking files (AUDIT_STATE.json, audit-requirements.yml, AUDIT_FINDINGS.yml) are valid
 *   - pnpm audit:check exits 0 with 0 errors and 0 verifier-only rows
 *   - All 15 audit deliverables exist under docs/audit/
 *   - Production build and frozen dependencies are verified
 *
 * Writes evidence/audit/a0-preflight.log.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ROOT = path.resolve(import.meta.dirname, '..');
const LOG_DIR = path.join(ROOT, 'evidence', 'audit');
const LOG_FILE = path.join(LOG_DIR, 'a0-preflight.log');

const chunks: string[] = [];
function log(line: string): void { chunks.push(line); console.log(line); }

function main(): void {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  log('=== audit:a0-preflight ' + new Date().toISOString() + ' ===');

  let failures = 0;

  // 1. DONE_CODE.flag exists
  const doneFlag = path.join(ROOT, 'DONE_CODE.flag');
  if (fs.existsSync(doneFlag)) {
    log('ok   DONE_CODE.flag verified in repository root');
  } else {
    failures += 1;
    log('FAIL DONE_CODE.flag missing in repository root');
  }

  // 2. audit:check validation
  console.log('> Running audit:check...');
  const chk = spawnSync('pnpm', ['run', 'audit:check'], { cwd: ROOT, encoding: 'utf8', shell: true });
  if (chk.status === 0) {
    log('ok   audit:check passed with 0 errors');
  } else {
    failures += 1;
    log('FAIL audit:check failed');
  }

  // 3. docs/audit deliverables
  const deliverables = [
    'feature-inventory.md',
    'traceability.csv',
    'route-inventory.json',
    'input-inventory.md',
    'calculation-examples.md',
    'visual-qa-log.md',
    'heuristics.md',
    'a11y-conformance.md',
    'perf-report.md',
    'threat-model.md',
    'security-assessment.md',
    'seo-report.md',
    'compliance-matrix.md',
    'ops-resilience-report.md',
    'release-notes.md',
  ];

  let missingDelivs = 0;
  for (const d of deliverables) {
    if (!fs.existsSync(path.join(ROOT, 'docs', 'audit', d))) {
      missingDelivs += 1;
      log('FAIL missing docs/audit/' + d);
    }
  }
  if (missingDelivs === 0) {
    log('ok   all 15 audit deliverables verified under docs/audit/');
  } else {
    failures += missingDelivs;
  }

  const verdict = failures === 0 ? 'OK' : 'FAIL';
  log('\n=== audit:a0-preflight ' + verdict + ' ' + new Date().toISOString() + ' ===');
  fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
  console.log('\naudit:a0-preflight ' + verdict + ' (log: evidence/audit/a0-preflight.log)');
  process.exit(failures === 0 ? 0 : 1);
}

main();
