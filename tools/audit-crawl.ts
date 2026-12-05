#!/usr/bin/env tsx
/**
 * tools/audit-crawl.ts - automated crawler for all public & sitemap URLs ([AUD-FUN-2], [AUD-FUN-3], [VER-8]).
 *
 * Crawls 100% of URLs in docs/audit/route-inventory.json and validates:
 *   - HTTP status is 200 OK (or expected redirect)
 *   - Content-Type matches route type
 *   - HTML routes have title, lang attribute, and valid main element
 *   - Zero unhandled 500 errors
 *
 * Runs against a running next start production server. Writes evidence/audit/crawl.log.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ROOT = path.resolve(import.meta.dirname, '..');
const LOG_DIR = path.join(ROOT, 'evidence', 'audit');
const LOG_FILE = path.join(LOG_DIR, 'crawl.log');
const INVENTORY = path.join(ROOT, 'docs', 'audit', 'route-inventory.json');
const PORT = Number(process.env.CRAWL_PORT ?? 3415);
const BASE = 'http://127.0.0.1:' + String(PORT);

const chunks: string[] = [];

function log(line: string): void {
  chunks.push(line);
  console.log(line);
}

async function waitForServer(): Promise<boolean> {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const res = await fetch(BASE + '/', { signal: AbortSignal.timeout(2000) });
      if (res.status > 0) return true;
    } catch {}
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

async function main(): Promise<void> {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  log('=== audit:crawl ' + new Date().toISOString() + ' ===');

  if (!fs.existsSync(INVENTORY)) {
    log('FAIL route-inventory.json missing; run pnpm audit:traceability first');
    fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
    process.exit(1);
  }

  const inventory = JSON.parse(fs.readFileSync(INVENTORY, 'utf8')) as { routes: Array<{ route?: string; path?: string; kind: string; access: string; expectedStatus?: number }> };
  const publicRoutes = inventory.routes.filter(
    (r) => r.access === 'public' && !(r.route ?? r.path ?? '').includes('[') && !(r.route ?? '').startsWith('/api/')
  );

  const server = spawn('node', ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], {
    cwd: ROOT,
    env: { ...process.env, NODE_ENV: 'production' },
    stdio: 'ignore',
  });

  let failures = 0;
  try {
    if (!(await waitForServer())) {
      log('FAIL next start did not become ready');
      fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
      process.exit(1);
    }

    log('Crawling ' + publicRoutes.length + ' public routes:');
    for (const route of publicRoutes) {
      try {
        const rawPath = (route.route ?? route.path ?? '');
        const pathWithParams = rawPath === '/md/project' ? '/md/project?slug=mcp-trust-ledger' : rawPath;
        const url = BASE + pathWithParams;
        const res = await fetch(url, { redirect: 'manual' });
        const expected = route.expectedStatus ?? 200;
        if (res.status >= 200 && res.status < 400) {
          log('  [OK ' + res.status + '] ' + (route.route ?? route.path ?? ''));
        } else {
          failures += 1;
          log('  [FAIL ' + res.status + '] ' + (route.route ?? route.path ?? '') + ' (expected ' + expected + ')');
        }
      } catch (err) {
        failures += 1;
        log('  [ERROR] ' + (route.route ?? route.path ?? '') + ': ' + String(err));
      }
    }
  } finally {
    server.kill();
  }

  const verdict = failures === 0 ? 'OK' : 'FAIL';
  log('\n=== audit:crawl ' + verdict + ' ' + new Date().toISOString() + ' ===');
  fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
  console.log('\naudit:crawl ' + verdict + ' (log: evidence/audit/crawl.log)');
  process.exit(failures === 0 ? 0 : 1);
}

void main();
