#!/usr/bin/env tsx
/** tools/license-audit.ts - dependency licence ledger and allowlist ([AUD-CMP-6]). */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ROOT = path.resolve(import.meta.dirname, '..');
const STORE = path.join(ROOT, 'node_modules', '.pnpm');

const ALLOWED = new Set([
  'MIT', 'ISC', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD', 'Unlicense', 'CC0-1.0',
  'MPL-2.0', 'CC-BY-4.0', 'BlueOak-1.0.0', 'Python-2.0', 'Artistic-2.0', 'WTFPL', 'Zlib', 'MIT-0',
  'Apache-2.0 WITH LLVM-exception', 'BSD', 'OFL-1.1', 'SIL OPEN FONT LICENSE', 'CC-BY-3.0',
  'CC BY-SA 4.0', 'LGPL-3.0-or-later',
]);

interface Entry { name: string; version: string; license: string; }

function readPackageJson(file: string): Record<string, unknown> | null {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>; } catch { return null; }
}

function collect(): Entry[] {
  const entries: Entry[] = [];
  if (!fs.existsSync(STORE)) return entries;
  for (const dir of fs.readdirSync(STORE, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    const modules = path.join(STORE, dir.name, 'node_modules');
    if (!fs.existsSync(modules)) continue;
    for (const candidate of fs.readdirSync(modules, { withFileTypes: true })) {
      if (!candidate.isDirectory()) continue;
      const names: string[] = [];
      if (candidate.name.startsWith('@')) {
        for (const scoped of fs.readdirSync(path.join(modules, candidate.name), { withFileTypes: true })) {
          if (scoped.isDirectory()) names.push(candidate.name + '/' + scoped.name);
        }
      } else names.push(candidate.name);
      for (const name of names) {
        const pkg = readPackageJson(path.join(modules, name, 'package.json'));
        if (!pkg) continue;
        const license = typeof pkg.license === 'string' ? pkg.license : Array.isArray(pkg.licenses) ? (pkg.licenses as { type?: string }[]).map((l) => l.type ?? '').join(' OR ') : 'UNKNOWN';
        entries.push({ name: String(pkg.name ?? name), version: String(pkg.version ?? ''), license: license || 'UNKNOWN' });
      }
    }
  }
  return entries;
}

function allowed(license: string): boolean {
  const expression = license.replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
  if (ALLOWED.has(expression)) return true;
  return expression.split(/\s+OR\s+/).some((part) => {
    if (ALLOWED.has(part.trim())) return true;
    const andParts = part.split(/\s+AND\s+/);
    return andParts.length > 1 && andParts.every((piece) => ALLOWED.has(piece.trim()));
  });
}

function main(): void {
  const entries = collect();
  const violations = entries.filter((entry) => !allowed(entry.license));
  console.log('license:audit - ' + entries.length + ' installed package(s) inspected');
  const byLicense = new Map<string, number>();
  for (const entry of entries) byLicense.set(entry.license, (byLicense.get(entry.license) ?? 0) + 1);
  const summary = [...byLicense.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
  console.log('  licences: ' + summary.map(([license, count]) => license + '=' + count).join(', '));
  if (entries.length === 0) {
    console.error('license:audit FAIL - no installed packages found; run pnpm install');
    process.exit(1);
  }
  for (const violation of violations.slice(0, 25)) console.log('  disallowed: ' + violation.name + '@' + violation.version + ' -> ' + violation.license);
  if (violations.length > 0) {
    console.error('license:audit FAIL - ' + violations.length + ' package(s) outside the licence allowlist');
    process.exit(1);
  }
  console.log('license:audit OK');
}

main();
