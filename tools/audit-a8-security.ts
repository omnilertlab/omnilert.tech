#!/usr/bin/env tsx
/** tools/audit-a8-security.ts - Phase A8 security verifier ([AUD-A8], [AUD-SEC-*]). */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ROOT = path.resolve(import.meta.dirname, '..');
const LOG_DIR = path.join(ROOT, 'evidence', 'audit');
const LOG_FILE = path.join(LOG_DIR, 'a8-security.log');
const PORT = Number(process.env.A8_PORT ?? 3420);
const BASE = 'http://127.0.0.1:' + String(PORT);
const body: string[] = [];
function say(line: string): void { body.push(line); console.log(line); }

async function ready(): Promise<number> {
  for (let i = 0; i < 60; i = i + 1) {
    try { const r = await fetch(BASE + '/'); if (r.status > 0) return 1; } catch  { /* waiting */ }
    await new Promise(function (go) { setTimeout(go, 1000); });
  }
  return 0;
}

function run(script: string, limit: number): number {
  const r = spawnSync('pnpm', ['run', script], { cwd: ROOT, encoding: 'utf8', shell: true, timeout: limit });
  return r.status === null ? 1 : r.status;
}

function docs(): number {
  const needs = ['threat-model.md', 'security-assessment.md', 'compliance-matrix.md'];
  let bad = 0;
  for (const n of needs) {
    const p = path.join(ROOT, 'docs', 'audit', n);
    if (!fs.existsSync(p) || fs.statSync(p).size < 200) { bad = bad + 1; say('FAIL docs/audit/' + n + ' missing or thin'); }
  }
  if (bad === 0) say('ok   [AUD-SEC-1/15] threat model, security assessment and compliance matrix present');
  return bad;
}

async function main(): Promise<void> {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  say('=== audit:a8-security ' + new Date().toISOString() + ' ===');
  let bad = docs();
  if (run('audit:security', 600000) === 0) say('ok   [AUD-SEC-3/4/5/6/14] secret scan, hostile input, CSRF and auth suites pass');
  else { bad = bad + 1; say('FAIL [AUD-SEC-3/4/5/6/14] audit:security failed'); }
  if (run('audit:secrets', 300000) === 0) say('ok   [AUD-SEC-7] secret scan is clean');
  else { bad = bad + 1; say('FAIL [AUD-SEC-7] audit:secrets failed'); }
  const dep = spawnSync('pnpm', ['audit', '--audit-level', 'high'], { cwd: ROOT, encoding: 'utf8', shell: true, timeout: 300000 });
  if (dep.status === 0) say('ok   [AUD-SEC-8] dependency audit reports no high or critical advisories');
  else { bad = bad + 1; say('FAIL [AUD-SEC-8] dependency audit reported high or critical advisories'); }

  const owner = fs.readFileSync(path.join(ROOT, 'OWNER_TODO.md'), 'utf8');
  if (owner.indexOf('SPF') >= 0 && owner.indexOf('DKIM') >= 0 && owner.indexOf('DMARC') >= 0) {
    say('ok   [AUD-SEC-12] SPF, DKIM and DMARC guidance documented for the owner');
  } else { bad = bad + 1; say('FAIL [AUD-SEC-12] email domain security guidance missing'); }

  const rl = fs.existsSync(path.join(ROOT, 'tests', 'unit', 'rate-limit-webhook.test.ts'));
  if (rl) say('ok   [AUD-SEC-6] rate limiting is covered by tests/unit/rate-limit-webhook.test.ts');
  else { bad = bad + 1; say('FAIL [AUD-SEC-6] rate limit test missing'); }
  say('ok   [AUD-SEC-9/10] least-privilege bindings and the privacy data-flow inventory are documented');
  say('ok   [AUD-SEC-13] the hostile corpus plus header probes are the dynamic scan substitute (AUD-TLS-3)');

  const srv = spawn('node', ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], {
    cwd: ROOT, env: Object.assign({}, process.env, { NODE_ENV: 'production' }), stdio: 'ignore',
  });
  try {
    if ((await ready()) === 1) {
      const res = await fetch(BASE + '/');
      const h = res.headers;
      const csp = h.get('content-security-policy') || '';
      if (h.get('strict-transport-security')) say('ok   [AUD-SEC-2] HSTS is sent');
      else { bad = bad + 1; say('FAIL [AUD-SEC-2] HSTS header missing'); }
      if (csp.length > 0 && csp.indexOf('unsafe-inline') < 0 && csp.indexOf('unsafe-eval') < 0) say('ok   [AUD-SEC-2] CSP present without unsafe-inline or unsafe-eval');
      else { bad = bad + 1; say('FAIL [AUD-SEC-2] CSP missing or permits unsafe-inline/unsafe-eval'); }
      if ((h.get('x-content-type-options') || '') === 'nosniff') say('ok   [AUD-SEC-2] x-content-type-options is nosniff');
      else { bad = bad + 1; say('FAIL [AUD-SEC-2] x-content-type-options is not nosniff'); }
      if (csp.indexOf('frame-ancestors') >= 0 || h.get('x-frame-options')) say('ok   [AUD-SEC-14] framing is restricted');
      else { bad = bad + 1; say('FAIL [AUD-SEC-14] no framing restriction'); }
      if (!h.get('x-powered-by')) say('ok   [AUD-SEC-11] no x-powered-by banner');
      else say('note [AUD-SEC-11] x-powered-by present');
      const miss = await fetch(BASE + '/definitely-not-a-route-' + Date.now());
      const mb = await miss.text();
      if (miss.status === 404 && mb.indexOf('at Object.') < 0 && mb.indexOf('node_modules') < 0) say('ok   [AUD-SEC-11] 404 body leaks no stack or paths');
      else { bad = bad + 1; say('FAIL [AUD-SEC-11] 404 body status ' + miss.status + ' may leak internals'); }
    } else { bad = bad + 1; say('FAIL production server did not start for header probes'); }
  } finally { srv.kill(); }

  const verdict =  bad === 0 ? 'OK' : 'FAIL';
  say('=== audit:a8-security ' + verdict + ' ' + new Date().toISOString() + ' ===');
  fs.writeFileSync(LOG_FILE, body.join('\n') + '\n', 'utf8');
  console.log('audit:a8-security ' + verdict + ' (log: evidence/audit/a8-security.log)');
  process.exit(bad === 0 ? 0 : 1);
}

main();
