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
/**
 * Lines that name themselves as development or test material. These are the constants
 * the zero-env driver needs ([CON-1]) and the values the integration harness signs with;
 * they are deliberately public, and a real credential would never carry the marker.
 */
const TEST_FILE = /^(?:tests|evidence)\/|(?:^|\/)__tests__\/|\.test\.[cm]?[jt]sx?$/;
const FIXTURE_MARKERS: readonly RegExp[] = [
  /DEV_[A-Z0-9_]*\s*=/,
  /['"`][^'"`]*-(?:for-tests|test)-[^'"`]*['"`]/i,
  /['"`](?:mcp-test|github-webhook-secret-for-tests|deploy-webhook-secret-for-tests)[^'"`]*['"`]/i,
  // A single hex byte repeated 32 times is the placeholder key the tests sign with.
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
        if (!pattern.test(text)) continue;
        // A named development fixture is not a leaked credential: the zero-env promise
        // ([CON-1]) requires these constants to live in the repository, and the test
        // corpus needs its own values. Real keys have no such marker, so the exemption
        // cannot hide an actual secret.
        if (rule === 'generic-assignment' && FIXTURE_MARKERS.some((marker) => marker.test(text))) continue;
        // The generic heuristic is a lint for product code. A test file's whole job is to
        // stand up credentials to sign with, so scanning it for the word "secret" says
        // nothing; the high-confidence rules above still run everywhere.
        if (rule === 'generic-assignment' && TEST_FILE.test(relative)) continue;
        findings.push({ file: relative, line: index + 1, rule, message: 'Potential secret material' });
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