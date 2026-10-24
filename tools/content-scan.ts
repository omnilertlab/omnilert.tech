#!/usr/bin/env tsx
/** tools/content-scan.ts - content, brand and dependency hygiene ([BRAND-3], [H6], [H17]). */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ROOT = path.resolve(import.meta.dirname, '..');
const SKIP_DIRS = new Set(['node_modules', '.next', '.git', 'coverage', '.cleanroom', 'evidence', 'tests']);
const TEXT_EXTENSIONS = new Set(['.ts', '.tsx', '.css', '.md', '.json', '.txt', '.yml', '.yaml']);
const BRAND_ALLOWLIST = ['src/lib/seed/', 'tests/', 'docs/'];
const BANNED_IMPORTS = [/from\s+['\"]three['\"]/, /from\s+['\"]@react-three\//, /from\s+['\"]gsap['\"]/, /from\s+['\"]lenis['\"]/];

interface Finding { file: string; line: number; rule: string; message: string; }

function isAllowedForBrand(rel: string): boolean {
  return BRAND_ALLOWLIST.some((prefix) => rel.startsWith(prefix));
}

function scanFile(file: string, findings: Finding[]): void {
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.forEach((text, index) => {
    const line = index + 1;
    const add = (rule: string, message: string) => findings.push({ file: rel, line, rule, message });
    if (BANNED_IMPORTS.some((pattern) => pattern.test(text))) add('banned-dependency', 'Banned creative stack dependency imported');
    if (/lorem ipsum/i.test(text)) add('placeholder-copy', 'Lorem ipsum placeholder copy is forbidden');
    if (/PLACEHOLDER[_ -]|\[INSERT[^\]]*\]|your-(?:brand|company)/i.test(text)) add('placeholder-copy', 'Unresolved placeholder text');
    if (!isAllowedForBrand(rel)) {
      if (/Atelier Foundry/.test(text)) add('hardcoded-brand', 'Studio name must interpolate site_settings');
      if (/foundry\.studio/.test(text)) add('hardcoded-domain', 'Primary domain must come from site_settings');
    }
    if (/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(text)) add('secret', 'Private key material in repository');
    if (/\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}/.test(text)) add('secret', 'API-key-looking secret in repository');
  });
}

function walk(dir: string, findings: Finding[]): number {
  if (!fs.existsSync(dir)) return 0;
  let scanned = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) scanned += walk(path.join(dir, entry.name), findings);
    } else if (entry.isFile() && TEXT_EXTENSIONS.has(path.extname(entry.name))) {
      scanFile(path.join(dir, entry.name), findings);
      scanned += 1;
    }
  }
  return scanned;
}

function main(): void {
  const findings: Finding[] = [];
  let scanned = 0;
  for (const dir of ['src', 'public']) scanned += walk(path.join(ROOT, dir), findings);
  console.log('content:scan - scanned ' + scanned + ' file(s)');
  for (const finding of findings) console.log('  ' + finding.file + ':' + finding.line + ' [' + finding.rule + '] ' + finding.message);
  if (findings.length > 0) {
    console.error('content:scan FAIL - ' + findings.length + ' finding(s)');
    process.exit(1);
  }
  console.log('content:scan OK');
}

main();
