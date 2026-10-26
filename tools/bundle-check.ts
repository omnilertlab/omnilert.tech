#!/usr/bin/env tsx
/** tools/bundle-check.ts - client bundle budget check ([AUD-PRF-*]); requires a production build. */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import zlib from 'node:zlib';

const ROOT = path.resolve(import.meta.dirname, '..');
const NEXT_DIR = path.join(ROOT, '.next');
const TOTAL_BUDGET = 900 * 1024;
const CHUNK_BUDGET = 300 * 1024;

function walk(dir: string, out: string[]): void {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.isFile() && entry.name.endsWith('.js')) out.push(full);
  }
}

/**
 * The budgets are stated against the bytes a browser downloads, so every size here is
 * the gzipped length of the emitted chunk ([AUD-PRF-1] "<= 165 KB gz First-Load JS").
 * Measuring raw bytes would compare against a number the requirement never set.
 */
function wireSize(file: string): number {
  return zlib.gzipSync(fs.readFileSync(file), { level: 9 }).length;
}

function main(): void {
  if (!fs.existsSync(path.join(NEXT_DIR, 'BUILD_ID'))) {
    console.error('bundle:check FAIL - no production build found (.next/BUILD_ID missing); run pnpm build first');
    process.exit(1);
  }
  const files: string[] = [];
  walk(path.join(NEXT_DIR, 'static'), files);
  if (files.length === 0) { console.error('bundle:check FAIL - no client chunks found'); process.exit(1); }
  const sized = files.map((file) => ({ file: path.relative(ROOT, file), size: wireSize(file) })).sort((a, b) => b.size - a.size);
  const total = sized.reduce((sum, entry) => sum + entry.size, 0);
  console.log('bundle:check - ' + sized.length + ' client chunk(s), total ' + (total / 1024).toFixed(1) + ' KiB gzipped');
  console.log('  largest: ' + sized.slice(0, 5).map((entry) => entry.file + '=' + (entry.size / 1024).toFixed(1) + 'KiB').join(', '));
  const failures: string[] = [];
  if (total > TOTAL_BUDGET) failures.push('total client JS ' + (total / 1024).toFixed(1) + ' KiB exceeds budget ' + (TOTAL_BUDGET / 1024).toFixed(0) + ' KiB');
  for (const entry of sized) if (entry.size > CHUNK_BUDGET) failures.push(entry.file + ' is ' + (entry.size / 1024).toFixed(1) + ' KiB (chunk budget ' + (CHUNK_BUDGET / 1024).toFixed(0) + ' KiB)');
  if (failures.length > 0) {
    console.error('bundle:check FAIL');
    for (const failure of failures) console.error('  - ' + failure);
    process.exit(1);
  }
  console.log('bundle:check OK');
}

main();
