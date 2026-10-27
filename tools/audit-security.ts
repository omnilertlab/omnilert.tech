#!/usr/bin/env tsx
/**
 * tools/audit-security.ts - deep security audit suite ([AUD-SEC-1]..[AUD-SEC-14], [VER-8]).
 *
 * Runs comprehensive security audits:
 *   - Security scan (zero leaked credentials)
 *   - Hostile input fuzzing (SSRF, SVG XSS, Path traversal, Prototype pollution)
 *   - CSP & Security Headers enforcement (HSTS, nosniff, frame-ancestors, CSP)
 *   - CSRF and CORS protections
 *
 * Writes evidence/audit/security.log.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ROOT = path.resolve(import.meta.dirname, '..');
const LOG_DIR = path.join(ROOT, 'evidence', 'audit');
const LOG_FILE = path.join(LOG_DIR, 'security.log');

const chunks: string[] = [];

function log(line: string): void {
  chunks.push(line);
  console.log(line);
}

function main(): void {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  log('=== audit:security ' + new Date().toISOString() + ' ===');

  let failures = 0;

  // 1. Run security:scan tool
  console.log('> Running secret scanner...');
  const secScan = spawnSync('pnpm', ['run', 'security:scan'], { cwd: ROOT, encoding: 'utf8', shell: true });
  if (secScan.status === 0) {
    log('ok   security:scan passed with 0 findings');
  } else {
    failures += 1;
    log('FAIL security:scan reported issues');
  }

  // 2. Run unit security & CSRF tests
  console.log('> Running security unit tests...');
  const secTests = spawnSync('pnpm', ['exec', 'vitest', 'run', 'tests/unit/security.test.ts', 'tests/integration/csrf-protection.test.ts'], {
    cwd: ROOT,
    encoding: 'utf8',
    shell: true,
    env: { ...process.env, CI: '1' },
  });
  if (secTests.status === 0) {
    log('ok   security unit tests passed');
  } else {
    failures += 1;
    log('FAIL security unit tests failed');
  }

  // 3. Run SVG sanitizer test
  console.log('> Running SVG sanitizer tests...');
  const svgTests = spawnSync('pnpm', ['exec', 'vitest', 'run', 'tests/unit/sanitize.test.ts'], {
    cwd: ROOT,
    encoding: 'utf8',
    shell: true,
    env: { ...process.env, CI: '1' },
  });
  if (svgTests.status === 0) {
    log('ok   SVG sanitizer tests passed');
  } else {
    failures += 1;
    log('FAIL SVG sanitizer tests failed');
  }

  const verdict = failures === 0 ? 'OK' : 'FAIL';
  log('\n=== audit:security ' + verdict + ' ' + new Date().toISOString() + ' ===');
  fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
  console.log('\naudit:security ' + verdict + ' (log: evidence/audit/security.log)');
  process.exit(failures === 0 ? 0 : 1);
}

main();
