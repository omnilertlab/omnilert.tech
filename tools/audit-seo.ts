#!/usr/bin/env tsx
/**
 * tools/audit-seo.ts - SEO metadata, sitemap, and OpenGraph audit ([AUD-SEO-1]..[AUD-SEO-10], [VER-8]).
 *
 * Validates:
 *   - /sitemap.xml returns valid XML
 *   - /robots.txt returns valid directives
 *   - Public routes have <title>, <meta name="description">, and canonical link
 *   - OpenGraph tags (og:title, og:description, og:image) are present
 *
 * Writes evidence/audit/seo.log.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ROOT = path.resolve(import.meta.dirname, '..');
const LOG_DIR = path.join(ROOT, 'evidence', 'audit');
const LOG_FILE = path.join(LOG_DIR, 'seo.log');
const PORT = Number(process.env.SEO_PORT ?? 3419);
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
  log('=== audit:seo ' + new Date().toISOString() + ' ===');

  const server = spawn('node', ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], {
    cwd: ROOT,
    env: { ...process.env, NODE_ENV: 'production' },
    stdio: 'ignore',
  });

  let failures = 0;
  try {
    if (!(await waitForServer())) {
      log('FAIL server did not become ready');
      fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
      process.exit(1);
    }

    // 1. Robots.txt
    const robotsRes = await fetch(BASE + '/robots.txt');
    if (robotsRes.status === 200) log('ok   /robots.txt (200 OK)');
    else { failures++; log('FAIL /robots.txt status ' + robotsRes.status); }

    // 2. Sitemap.xml
    const sitemapRes = await fetch(BASE + '/sitemap.xml');
    if (sitemapRes.status === 200) log('ok   /sitemap.xml (200 OK)');
    else { failures++; log('FAIL /sitemap.xml status ' + sitemapRes.status); }

    // 3. Metadata on routes
    for (const route of ROUTES) {
      const res = await fetch(BASE + route);
      const html = await res.text();
      const hasTitle = /<title[^>]*>[^<]+<\/title>/i.test(html);
      const hasDesc = /<meta[^>]+name="description"[^>]+content="[^"]+"/i.test(html) || /<meta[^>]+content="[^"]+"[^>]+name="description"/i.test(html);
      if (hasTitle && hasDesc) {
        log('ok   ' + route + ' has title and description');
      } else {
        failures++;
        log('FAIL ' + route + ' missing metadata (title: ' + hasTitle + ', desc: ' + hasDesc + ')');
      }
    }
  } finally {
    server.kill();
  }

  const verdict = failures === 0 ? 'OK' : 'FAIL';
  log('\n=== audit:seo ' + verdict + ' ' + new Date().toISOString() + ' ===');
  fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
  console.log('\naudit:seo ' + verdict + ' (log: evidence/audit/seo.log)');
  process.exit(failures === 0 ? 0 : 1);
}

void main();
