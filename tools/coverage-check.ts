#!/usr/bin/env tsx
/**
 * tools/coverage-check.ts - branch-coverage gate for the pure-logic core.
 *
 * Reads `coverage/coverage-summary.json` (vitest json-summary reporter) and
 * requires >= 90% branch coverage on `src/lib/math.ts` and every
 * `src/lib/security/*.ts` module (P1 gate, H7).
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ROOT = path.resolve(import.meta.dirname, '..');
const SUMMARY = path.join(ROOT, 'coverage', 'coverage-summary.json');
const THRESHOLD = 90;
const REQUIRED = (file: string): boolean => /src\/lib\/(math|security\/[^/]+)\.ts$/.test(file.replace(/\\/g, '/'));

interface Metric { total: number; covered: number; pct: number }
interface SummaryEntry { branches?: Metric; lines?: Metric }

function main(): void {
  if (!fs.existsSync(SUMMARY)) {
    console.error('coverage:check FAIL - coverage/coverage-summary.json missing. Run "pnpm test" first.');
    process.exit(1);
  }
  const summary = JSON.parse(fs.readFileSync(SUMMARY, 'utf8')) as Record<string, SummaryEntry>;
  const rows: { file: string; branches: number; lines: number }[] = [];
  const failures: string[] = [];
  for (const [key, entry] of Object.entries(summary)) {
    if (key === 'total') continue;
    const relative = path.relative(ROOT, key).split(path.sep).join('/');
    if (!REQUIRED(relative)) continue;
    const branches = entry.branches?.pct ?? 0;
    const lines = entry.lines?.pct ?? 0;
    rows.push({ file: relative, branches, lines });
    if (branches < THRESHOLD) failures.push(relative + ' branch coverage ' + branches.toFixed(2) + '% < ' + THRESHOLD + '%');
    if (lines < THRESHOLD) failures.push(relative + ' line coverage ' + lines.toFixed(2) + '% < ' + THRESHOLD + '%');
  }
  if (rows.length === 0) {
    console.error('coverage:check FAIL - no covered files matched src/lib/math.ts or src/lib/security/*.ts');
    process.exit(1);
  }
  rows.sort((a, b) => a.file.localeCompare(b.file));
  for (const row of rows) {
    const status = row.branches >= THRESHOLD && row.lines >= THRESHOLD ? 'PASS' : 'FAIL';
    console.log(status + '  ' + row.file.padEnd(42) + ' branches ' + row.branches.toFixed(2) + '%  lines ' + row.lines.toFixed(2) + '%');
  }
  if (failures.length > 0) {
    console.error('\ncoverage:check FAIL - ' + String(failures.length) + ' module(s) below the ' + THRESHOLD + '% gate:');
    for (const failure of failures) console.error('  - ' + failure);
    process.exit(1);
  }
  console.log('\ncoverage:check OK - ' + String(rows.length) + ' modules at or above ' + THRESHOLD + '% branch and line coverage');
}

main();
