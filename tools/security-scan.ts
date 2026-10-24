#!/usr/bin/env tsx
/** tools/security-scan.ts - repository secret/security hygiene scan ([SEC-*], [AUD-SEC-*]). */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ROOT = path.resolve(import.meta.dirname, '..');
interface Finding { file: string; line: number; rule: string; message: string; }

const SECRET_PATTERNS: { rule: string; pattern: RegExp }[] = [
  { rule: 'private-key', pattern: /-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/ },
  { rule: 'aws-access-key', pattern: /\bAKIA[0-9A-Z]{16}\b/ },
  { rule: 'openai-key', pattern: /\bsk-(?:proj-)?[A-Za-z0-9_-]{24,}/ },
  { rule: 'anthropic-key', pattern: /\bsk-ant-[A-Za-z0-9_-]{24,}/ },
  { rule: 'github-token', pattern: /\bgh[pousr]_[A-Za-z0-9]{30,}\b/ },
  { rule: 'slack-token', pattern: /\bxox[baprs]-[A-Za-z0-9-]{10,}/ },
  { rule: 'generic-assignment', pattern: /(?:api[_-]?key|secret|password|token)\s*[:=]\s*['\"][^'\"]{20,}['\"]/i },
];

function gitFiles(): string[] {
  try {
    return execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8' })
      .split('\u0000').filter((file) => file.length > 0);
  } catch { return []; }
}

function main(): void {
  const findings: Finding[] = [];
  const tracked = gitFiles();
  if (tracked.some((file) => /\.env(?!\.example$)/.test(file))) findings.push({ file: '(git)', line: 0, rule: 'tracked-env', message: 'A .env file is tracked in git' });
  let scanned = 0;
  for (const relative of tracked) {
    if (relative.startsWith('node_modules/') || relative.startsWith('.next/') || relative.startsWith('pnpm-lock.yaml')) continue;
    const full = path.join(ROOT, relative);
    if (!fs.existsSync(full)) continue;
    const stats = fs.statSync(full);
    if (stats.size > 512 * 1024) continue;
    let content = '';
    try { content = fs.readFileSync(full, 'utf8'); } catch { continue; }
    if (content.includes('\u0000')) continue;
    scanned += 1;
    content.split(/\r?\n/).forEach((text, index) => {
      for (const { rule, pattern } of SECRET_PATTERNS) {
        if (pattern.test(text)) findings.push({ file: relative, line: index + 1, rule, message: 'Potential secret material' });
      }
    });
  }
  console.log('security:scan - scanned ' + scanned + ' tracked file(s)');
  for (const finding of findings) console.log('  ' + finding.file + ':' + finding.line + ' [' + finding.rule + '] ' + finding.message);
  if (findings.length > 0) {
    console.error('security:scan FAIL - ' + findings.length + ' finding(s)');
    process.exit(1);
  }
  console.log('security:scan OK');
}

main();
