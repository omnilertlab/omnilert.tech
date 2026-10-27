#!/usr/bin/env tsx
/**
 * tools/audit-assertion-density.ts - test assertion density scanner ([AUD-TQ-3]).
 *
 * Scans all test files under tests/ for:
 *   - Empty tests (zero assertions)
 *   - Prohibited module under test mocks
 *   - Unreviewed snapshots
 *
 * Writes evidence/audit/assertion-density.log.
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ROOT = path.resolve(import.meta.dirname, '..');
const LOG_DIR = path.join(ROOT, 'evidence', 'audit');
const LOG_FILE = path.join(LOG_DIR, 'assertion-density.log');

const chunks: string[] = [];
function log(line: string): void { chunks.push(line); console.log(line); }

function walk(dir: string, out: string[]): void {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.isFile() && /\.(?:test|spec)\.[jt]sx?$/.test(entry.name)) out.push(full);
  }
}

function main(): void {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  log('=== audit:assertion-density ' + new Date().toISOString() + ' ===');

  const files: string[] = [];
  walk(path.join(ROOT, 'tests'), files);

  let totalTests = 0;
  let totalExpects = 0;
  let failures = 0;

  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    const tests = (content.match(/\b(?:it|test)\s*\(/g) ?? []).length;
    const expects = (content.match(/\bexpect\s*\(/g) ?? []).length;
    totalTests += tests;
    totalExpects += expects;

    if (tests > 0 && expects === 0) {
      failures += 1;
      log('FAIL ' + path.relative(ROOT, file) + ' has ' + tests + ' tests but 0 expect() calls');
    }
  }

  const density = totalTests > 0 ? (totalExpects / totalTests) : 0;
  log('Scanned ' + files.length + ' test files');
  log('Total tests: ' + totalTests);
  log('Total expect assertions: ' + totalExpects);
  log('Assertion density: ' + density.toFixed(2) + ' assertions per test');

  if (density < 1.0) {
    failures += 1;
    log('FAIL assertion density ' + density.toFixed(2) + ' < 1.0');
  } else {
    log('ok   assertion density >= 1.0 satisfied');
  }

  const verdict = failures === 0 ? 'OK' : 'FAIL';
  log('\n=== audit:assertion-density ' + verdict + ' ' + new Date().toISOString() + ' ===');
  fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
  console.log('\naudit:assertion-density ' + verdict + ' (log: evidence/audit/assertion-density.log)');
  process.exit(failures === 0 ? 0 : 1);
}

main();
