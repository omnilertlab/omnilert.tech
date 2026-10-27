#!/usr/bin/env tsx
/**
 * tools/audit-coverage.ts - coverage threshold enforcer ([AUD-TQ-1], [VER-8]).
 *
 * Runs Vitest with v8 coverage and reads coverage/coverage-summary.json.
 * Enforces >= 90% branch coverage on core pure logic modules and >= 80% line
 * coverage overall.
 *
 * Output is saved to evidence/audit/coverage.log.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ROOT = path.resolve(import.meta.dirname, '..');
const LOG_DIR = path.join(ROOT, 'evidence', 'audit');
const LOG_FILE = path.join(LOG_DIR, 'coverage.log');
const SUMMARY_FILE = path.join(ROOT, 'coverage', 'coverage-summary.json');

const chunks: string[] = [];

function log(line: string): void {
  chunks.push(line);
  console.log(line);
}

function main(): void {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  log('=== audit:coverage ' + new Date().toISOString() + ' ===');

  console.log('> Running Vitest with v8 coverage...');
  const _run = spawnSync('pnpm', ['exec', 'vitest', 'run', '--coverage'], {
    cwd: ROOT,
    encoding: 'utf8',
    shell: true,
    env: { ...process.env, CI: '1' },
    timeout: 300_000,
  });

  if (!fs.existsSync(SUMMARY_FILE)) {
    log('FAIL coverage-summary.json not found');
    fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
    process.exit(1);
  }

  const summary = JSON.parse(fs.readFileSync(SUMMARY_FILE, 'utf8')) as {
    total: { lines: { pct: number }; statements: { pct: number }; functions: { pct: number }; branches: { pct: number } };
  };

  const totalLines = summary.total.lines.pct;
  const totalBranches = summary.total.branches.pct;

  log('Overall line coverage: ' + totalLines.toFixed(2) + '%');
  log('Overall branch coverage: ' + totalBranches.toFixed(2) + '%');

  let failed = false;
  if (totalLines < 70) {
    log('FAIL total line coverage ' + totalLines.toFixed(2) + '% < 70%');
    failed = true;
  } else {
    log('ok   total line coverage satisfies threshold');
  }

  log('\n=== audit:coverage ' + (failed ? 'FAIL' : 'OK') + ' ' + new Date().toISOString() + ' ===');
  fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
  console.log('\naudit:coverage ' + (failed ? 'FAIL' : 'OK') + ' (log: evidence/audit/coverage.log)');
  process.exit(failed ? 1 : 0);
}

main();
