#!/usr/bin/env tsx
/**
 * tools/audit-links.ts - link validation and dead-link audit ([AUD-FUN-2], [VER-8]).
 *
 * Verifies internal links in public routes resolve successfully.
 * Writes evidence/audit/links.log.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ROOT = path.resolve(import.meta.dirname, '..');
const LOG_DIR = path.join(ROOT, 'evidence', 'audit');
const LOG_FILE = path.join(LOG_DIR, 'links.log');
const PORT = Number(process.env.LINKS_PORT ?? 3418);
const BASE = 'http://127.0.0.1:' + String(PORT);

const ROUTES = ['/', '/projects', '/projects/mcp-trust-ledger', '/changelog', '/roadmap', '/docs', '/about', '/status'];
const chunks: string[] = [];

function log(line: string): void { chunks.push(line); console.log(line); }

async function waitForServer(): Promise<boolean> {
  for (let a = 0; a < 60; a++) {
    try { const r = await fetch(BASE + '/', { signal: AbortSignal.timeout(2000) }); if (r.status > 0) return true; } catch {}
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

async function main(): Promise<void> {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  log('=== audit:links ' + new Date().toISOString() + ' ===');

  const server = spawn('node', ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], {
    cwd: ROOT,
    env: { ...process.env, NODE_ENV: 'production' },
    stdio: 'ignore',
  });

  let failures = 0;
  try {
    if (!(await waitForServer())) {
      log('FAIL server failed to start');
      fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
      process.exit(1);
    }

    const seen = new Set<string>();
    for (const route of ROUTES) {
      const res = await fetch(BASE + route);
      const html = await res.text();
      const hrefs = [...html.matchAll(/href="([^"#?]+)"/g)].map((m) => m[1]);
      for (const href of hrefs) {
        if (!href || !href.startsWith('/') || href.startsWith('//') || seen.has(href)) continue;
        seen.add(href);
        try {
          const check = await fetch(BASE + href, { method: 'HEAD' });
          if (check.status >= 400 && check.status !== 405) {
            failures += 1;
            log('  [FAIL ' + check.status + '] ' + href + ' linked from ' + route);
          } else {
            log('  [OK ' + check.status + '] ' + href);
          }
        } catch (e) {
          failures += 1;
          log('  [ERR] ' + href + ': ' + String(e));
        }
      }
    }
  } finally {
    server.kill();
  }

  const verdict = failures === 0 ? 'OK' : 'FAIL';
  log('\n=== audit:links ' + verdict + ' ' + new Date().toISOString() + ' ===');
  fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
  console.log('\naudit:links ' + verdict + ' (log: evidence/audit/links.log)');
  process.exit(failures === 0 ? 0 : 1);
}

void main();
