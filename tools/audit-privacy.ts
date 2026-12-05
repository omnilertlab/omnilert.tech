#!/usr/bin/env tsx
/**
 * tools/audit-privacy.ts - cookie-before-consent and GPC proofs ([PRIV-1], [VER-3]).
 *
 * [PRIV-1] requires zero non-essential cookies and zero third-party requests before
 * consent, and requires the studio to honour `Sec-GPC: 1`. The proof is behavioural:
 * a real browser loads every public surface with a clean context, records every cookie
 * and every outgoing request, and fails if either set is non-empty for anything that is
 * not first-party.
 *
 * A GPC probe then loads the same pages with the header set and asserts the response
 * carries no non-essential `Set-Cookie` either.
 *
 * Runs against a production build (`next start`) so the proof describes what ships.
 * Writes evidence/audit/privacy.log.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { chromium } from '@playwright/test';

const ROOT = path.resolve(import.meta.dirname, '..');
const LOG_DIR = path.join(ROOT, 'evidence', 'audit');
const LOG_FILE = path.join(LOG_DIR, 'privacy.log');
const PORT = Number(process.env.PRIVACY_PORT ?? 3411);
const BASE = 'http://127.0.0.1:' + String(PORT);

const ROUTES = ['/', '/projects', '/projects/mcp-trust-ledger', '/changelog', '/roadmap', '/docs', '/about', '/status', '/privacy', '/terms', '/accessibility', '/disclosures', '/tools/stack-explorer'];

/** Cookies a first-party studio session legitimately sets on first paint. */
const ESSENTIAL_COOKIES = new Set<string>(['foundry_session', 'foundry_consent', 'foundry_csrf']);

const chunks: string[] = [];

function log(line: string): void {
  chunks.push(line);
  console.log(line);
}

async function waitForServer(): Promise<boolean> {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(BASE + '/', { signal: AbortSignal.timeout(2000) });
      if (response.status > 0) return true;
    } catch {
      // server not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  return false;
}

async function main(): Promise<void> {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  log('=== audit:privacy ' + new Date().toISOString() + ' ===');

  if (!fs.existsSync(path.join(ROOT, '.next', 'BUILD_ID'))) {
    log('FAIL no production build: run "pnpm build" first ([PRIV-1] proof needs what ships)');
    fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
    process.exit(1);
  }

  const server = spawn('node', ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], {
    cwd: ROOT,
    env: { ...process.env, NODE_ENV: 'production' },
    stdio: 'ignore',
    shell: false,
  });

  let failures = 0;
  try {
    if (!(await waitForServer())) {
      log('FAIL server did not start on port ' + String(PORT));
      fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
      process.exit(1);
    }

    const browser = await chromium.launch();
    try {
      for (const route of ROUTES) {
        const context = await browser.newContext();
        const requests: string[] = [];
        const page = await context.newPage();
        page.on('request', (request) => {
          const url = new URL(request.url());
          if (url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') requests.push(request.url());
        });
        await page.goto(BASE + route, { waitUntil: 'load', timeout: 30000 });
        const cookies = await context.cookies();
        const offenders = cookies.filter((cookie) => !ESSENTIAL_COOKIES.has(cookie.name));

        if (offenders.length > 0) {
          failures += 1;
          log('FAIL ' + route + ' sets non-essential cookies: ' + offenders.map((c) => c.name).join(', '));
        }
        if (requests.length > 0) {
          failures += 1;
          log('FAIL ' + route + ' made ' + String(requests.length) + ' third-party request(s): ' + requests.slice(0, 5).join(', '));
        }
        if (offenders.length === 0 && requests.length === 0) {
          log('ok   ' + route + ' - no non-essential cookies, no third-party requests');
        }

        // [PRIV-1] honours Sec-GPC: 1 as well as navigator.globalPrivacyControl.
        const gpcContext = await browser.newContext({ extraHTTPHeaders: { 'Sec-GPC': '1' } });
        const gpcPage = await gpcContext.newPage();
        const gpcResponse = await gpcPage.goto(BASE + route, { waitUntil: 'load', timeout: 30000 });
        const setCookie = gpcResponse?.headers()['set-cookie'] ?? '';
        const gpcCookies = (await gpcContext.cookies()).filter((cookie) => !ESSENTIAL_COOKIES.has(cookie.name));
        if (gpcCookies.length > 0) {
          failures += 1;
          log('FAIL ' + route + ' with Sec-GPC: 1 still sets: ' + gpcCookies.map((c) => c.name).join(', '));
        } else if (setCookie.length === 0) {
          log('ok   ' + route + ' with Sec-GPC: 1 - no Set-Cookie inline data');
        }
        await gpcContext.close();
        await context.close();
      }
    } finally {
      await browser.close();
    }
  } finally {
    server.kill();
  }

  const verdict = failures === 0 ? 'OK' : 'FAIL';
  log('\n=== audit:privacy ' + verdict + ' ' + new Date().toISOString() + ' ===');
  fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
  console.log('\naudit:privacy ' + verdict + ' (log: evidence/audit/privacy.log)');
  process.exit(failures === 0 ? 0 : 1);
}

void main();
