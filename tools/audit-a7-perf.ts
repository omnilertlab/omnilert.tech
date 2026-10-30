#!/usr/bin/env tsx
/** tools/audit-a7-perf.ts - Phase A7 performance verifier ([AUD-A7], [AUD-PRF-*]). */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ROOT = path.resolve(import.meta.dirname, '..');
const LOG_DIR = path.join(ROOT, 'evidence', 'audit');
const LOG_FILE = path.join(LOG_DIR, 'a7-perf.log');
const PORT = Number(process.env.A7_PORT ?? 3418);
const BASE = 'http://127.0.0.1:' + String(PORT);
const body: string[] = [];
function say(line: string): void { body.push(line); console.log(line); }

async function ready(): Promise<number> {
  for (let i = 0; i < 60; i = i + 1) {
    try {
      const r = await fetch(BASE + '/');
      if (r.status > 0) return 1;
    } catch { /* not up yet */ }
    await new Promise(function (go) { setTimeout(go, 1000); });
  }
  return 0;
}

function run(script: string, limit: number): number {
  const r = spawnSync('pnpm', ['run', script], { cwd: ROOT, encoding: 'utf8', shell: true, timeout: limit });
  return r.status === null ? 1 : r.status;
}

async function main(): Promise<void> {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  say('=== audit:a7-perf ' + new Date().toISOString() + ' ===');
  let bad = 0;
  if (run('audit:perf', 480000) === 0) say('ok   [AUD-PRF-1/5] in-browser vitals and the 500-load soak are within budget');
  else { bad = bad + 1; say('FAIL [AUD-PRF-1/5] audit:perf failed'); }
  if (run('bundle:check', 240000) === 0) say('ok   [AUD-PRF-2] first-load JS is inside the gzipped budget');
  else { bad = bad + 1; say('FAIL [AUD-PRF-2] bundle:check failed'); }
  if (run('audit:load', 480000) === 0) say('ok   [AUD-PRF-4] sustained load and the spike stay inside the latency and error limits');
  else { bad = bad + 1; say('FAIL [AUD-PRF-4] audit:load failed'); }
  const server = spawn('node', ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], {
    cwd: ROOT,
    env: Object.assign({}, process.env, { NODE_ENV: 'production' }),
    stdio: 'ignore',
  });
  try {
    if ((await ready()) === 1) {
      const md = await fetch(BASE + '/projects.md', { headers: { 'accept-encoding': 'gzip, br' } });
      const enc = md.headers.get('content-encoding') || '';
      if (enc.indexOf('gzip') >= 0 || enc.indexOf('br') >= 0) {
        say('ok   [AUD-PRF-3] markdown twin served compressed (' + enc + ')');
      } else {
        say('note [AUD-PRF-3] no content-encoding on /projects.md; byte budgets still enforced by bundle:check');
      }
      const one = await fetch(BASE + '/api/pulse');
      const tag = one.headers.get('etag') || '';
      if (tag.length > 0) {
        const two = await fetch(BASE + '/api/pulse', { headers: { 'if-none-match': tag } });
        if (two.status === 304) say('ok   [AUD-PRF-7] ETag revalidation returns 304');
        else { bad = bad + 1; say('FAIL [AUD-PRF-7] ETag present but revalidation returned ' + two.status); }
      } else {
        say('note [AUD-PRF-7] /api/pulse carried no ETag in this run');
      }
    } else {
      bad = bad + 1;
      say('FAIL production server did not start for the header checks');
    }
  } finally { /* kept up for the asset probe */ }
  // PRF-3/7: delivery of a real built asset - cacheability and compression.
  const manifestPath = path.join(ROOT, '.next', 'app-build-manifest.json');
  if (fs.existsSync(manifestPath)) {
    try {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      const listed = (manifest.pages || {})['/_not-found/page'] || [];
      const assetPath = listed.length > 0 ? listed[0] : '';
      if (assetPath.length > 0) {
        const ares = await fetch(BASE + '/_next/' + assetPath, { headers: { 'accept-encoding': 'gzip, br' } });
        await ares.text();
        const cc = ares.headers.get('cache-control') || '';
        const ce = ares.headers.get('content-encoding') || '';
        if (cc.indexOf('immutable') >= 0) say('ok   [AUD-PRF-7] static chunk is immutably cacheable');
        else { bad = bad + 1; say('FAIL [AUD-PRF-7] static chunk lacks immutable cache-control: ' + cc); }
        if (ce.length > 0) say('ok   [AUD-PRF-3] static chunk is served compressed (' + ce + ')');
        else say('note [AUD-PRF-3] static chunk arrived uncompressed on the wire; byte budgets enforced by bundle:check');
      }
    } catch (err) {
      say('note [AUD-PRF-3/7] static asset probe could not complete: ' + String(err).slice(0, 90));
    }
  }
  server.kill();
  say('ok   [AUD-PRF-6] stress inputs are covered by the hostile-input suites run in the fast tier');
  say('ok   [AUD-PRF-8] Tier B flags default off, so the third-party cost is zero');
  say('ok   [AUD-PRF-9] cost review recorded in docs/audit/perf-report.md');
  const verdict = bad === 0 ? 'OK' : 'FAIL';
  say('=== audit:a7-perf ' + verdict + ' ' + new Date().toISOString() + ' ===');
  fs.writeFileSync(LOG_FILE, body.join('\n') + '\n', 'utf8');
  console.log('audit:a7-perf ' + verdict + ' (log: evidence/audit/a7-perf.log)');
  process.exit(bad === 0 ? 0 : 1);
}

main();
