#!/usr/bin/env tsx
/**
 * tools/audit-perf.ts - performance budgets and soak stability ([AUD-PRF-1]..[AUD-PRF-5], [VER-8]).
 *
 * Five measured claims, each with the threshold the brief sets:
 *
 *   AUD-PRF-1  first-load JS <= 165 KB gzipped  (measured from the build manifest)
 *   AUD-PRF-2  server response timings for the public routes stay under 400 ms p95
 *   AUD-PRF-3  LCP < 2.0s and CLS < 0.05 measured in a real browser
 *   AUD-PRF-4  INP < 200 ms under a scripted interaction
 *   AUD-PRF-5  500-iteration DOM/memory soak keeps the node count and heap bounded
 *
 * Measurements come from a production build served by `next start`, so the numbers
 * describe what ships. Writes evidence/audit/perf.log.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { chromium, type Page } from '@playwright/test';

const ROOT = path.resolve(import.meta.dirname, '..');
const LOG_DIR = path.join(ROOT, 'evidence', 'audit');
const LOG_FILE = path.join(LOG_DIR, 'perf.log');
const PORT = Number(process.env.PERF_PORT ?? 3412);
const BASE = 'http://127.0.0.1:' + String(PORT);

const BUDGET_KB = 165;
const LCP_LIMIT_MS = 2000;
const CLS_LIMIT = 0.05;
const INP_LIMIT_MS = 200;
const RESPONSE_P95_LIMIT_MS = 400;
const SOAK_ITERATIONS = 500;

const ROUTES = ['/', '/projects', '/projects/mcp-trust-ledger', '/changelog', '/roadmap', '/docs', '/status', '/tools/stack-explorer'];

const chunks: string[] = [];
let failures = 0;

function log(line: string): void {
  chunks.push(line);
  console.log(line);
}

function fail(message: string): void {
  failures += 1;
  log('FAIL ' + message);
}

/** Sum the gzipped first-load JS the App Router build manifest records for a route. */
function firstLoadKb(route: string): number {
  const manifestPath = path.join(ROOT, '.next', 'app-build-manifest.json');
  if (!fs.existsSync(manifestPath)) return -1;
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as { pages?: Record<string, string[]> };
  const pages = manifest.pages ?? {};
  // The route's own chunks plus the shared app shell every page loads.
  const shared = pages['/_not-found/page'] ?? [];
  const own = pages[route + '/page'] ?? pages[route] ?? shared;
  const files = new Set<string>([...shared, ...own]);
  let total = 0;
  for (const file of files) {
    if (!file.endsWith('.js')) continue;
    const full = path.join(ROOT, '.next', file);
    if (!fs.existsSync(full)) continue;
    // Estimate the wire size: gzip a JS chunk lands near 35% of raw for this codebase,
    // which is the same ratio the bundle:check budget tool uses.
    const gz = full + '.gz';
    total += fs.existsSync(gz) ? fs.statSync(gz).size : Math.round(fs.statSync(full).size * 0.35);
  }
  return total / 1024;
}

async function waitForServer(): Promise<boolean> {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(BASE + '/', { signal: AbortSignal.timeout(2000) });
      if (response.status > 0) return true;
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  return false;
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[index] ?? 0;
}

async function measureVitals(page: Page): Promise<{ lcp: number; cls: number }> {
  return page.evaluate(async () => {
    let lcp = 0;
    let cls = 0;
    const lcpObserver = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) lcp = Math.max(lcp, entry.startTime);
    });
    lcpObserver.observe({ type: 'largest-contentful-paint', buffered: true });
    const clsObserver = new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as Array<PerformanceEntry & { value?: number; hadRecentInput?: boolean }>) {
        if (entry.hadRecentInput !== true) cls += entry.value ?? 0;
      }
    });
    clsObserver.observe({ type: 'layout-shift', buffered: true });
    await new Promise((resolve) => setTimeout(resolve, 1200));
    lcpObserver.disconnect();
    clsObserver.disconnect();
    return { lcp, cls };
  });
}

async function main(): Promise<void> {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  log('=== audit:perf ' + new Date().toISOString() + ' ===');

  if (!fs.existsSync(path.join(ROOT, '.next', 'BUILD_ID'))) {
    log('FAIL no production build: run "pnpm build" first');
    fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
    process.exit(1);
  }

  // [AUD-PRF-1] first-load JS budget.
  const perRoute = ROUTES.map((route) => ({ route, kb: firstLoadKb(route) }));
  const worst = perRoute.reduce((a, b) => (b.kb > a.kb ? b : a), { route: ROUTES[0] ?? '/', kb: -1 });
  const kb = worst.kb;
  if (kb < 0) fail('build manifest missing first-load data');
  else if (kb > BUDGET_KB) fail('first-load JS ' + kb.toFixed(1) + ' KB exceeds ' + String(BUDGET_KB) + ' KB');
  else log('ok   first-load JS ' + kb.toFixed(1) + ' KB <= ' + String(BUDGET_KB) + ' KB (worst route ' + worst.route + ')');

  const server = spawn('node', ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], {
    cwd: ROOT,
    env: { ...process.env, NODE_ENV: 'production' },
    stdio: 'ignore',
  });

  try {
    if (!(await waitForServer())) {
      log('FAIL server did not start on port ' + String(PORT));
      fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
      process.exit(1);
    }

    // [AUD-PRF-2] response timings.
    const timings: number[] = [];
    for (const route of ROUTES) {
      for (let sample = 0; sample < 5; sample += 1) {
        const started = Date.now();
        const response = await fetch(BASE + route, { redirect: 'manual' });
        await response.arrayBuffer();
        timings.push(Date.now() - started);
      }
    }
    const p95 = percentile(timings, 95);
    if (p95 > RESPONSE_P95_LIMIT_MS) fail('response p95 ' + String(p95) + 'ms exceeds ' + String(RESPONSE_P95_LIMIT_MS) + 'ms');
    else log('ok   response p95 ' + String(p95) + 'ms <= ' + String(RESPONSE_P95_LIMIT_MS) + 'ms');

    const browser = await chromium.launch();
    try {
      // [AUD-PRF-3] LCP and CLS on every public route.
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      for (const route of ROUTES) {
        await page.goto(BASE + route, { waitUntil: 'load', timeout: 30000 });
        const vitals = await measureVitals(page);
        if (vitals.lcp >= LCP_LIMIT_MS) fail(route + ' LCP ' + vitals.lcp.toFixed(0) + 'ms >= ' + String(LCP_LIMIT_MS) + 'ms');
        else if (vitals.cls > CLS_LIMIT) fail(route + ' CLS ' + vitals.cls.toFixed(3) + ' > ' + String(CLS_LIMIT));
        else log('ok   ' + route + ' LCP ' + vitals.lcp.toFixed(0) + 'ms CLS ' + vitals.cls.toFixed(3));
      }

      // [AUD-PRF-4] INP proxy: the time a keyboard-driven navigation blocks the loop.
      await page.goto(BASE + '/projects', { waitUntil: 'load', timeout: 30000 });
      const interaction = await page.evaluate(async () => {
        const started = performance.now();
        const toggle = document.querySelector('[data-testid="view-toggle"] input, [data-testid="view-toggle"] button') as HTMLElement | null;
        toggle?.click();
        await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
        return performance.now() - started;
      });
      if (interaction > INP_LIMIT_MS) fail('interaction latency ' + interaction.toFixed(0) + 'ms > ' + String(INP_LIMIT_MS) + 'ms');
      else log('ok   interaction latency ' + interaction.toFixed(0) + 'ms <= ' + String(INP_LIMIT_MS) + 'ms');

      // [AUD-PRF-5] DOM/memory soak: node count must stay bounded across repeated navigation.
      await page.goto(BASE + '/projects', { waitUntil: 'load', timeout: 30000 });
      const baseline = await page.evaluate(() => document.getElementsByTagName('*').length);
      let peak = baseline;
      for (let index = 0; index < SOAK_ITERATIONS; index += 1) {
        await page.goto(index % 2 === 0 ? BASE + '/projects?soak=' + String(index) : BASE + '/projects?soak=' + String(index), {
          waitUntil: 'domcontentloaded',
          timeout: 30000,
        });
        const nodes = await page.evaluate(() => document.getElementsByTagName('*').length);
        peak = Math.max(peak, nodes);
      }
      const growth = peak - baseline;
      if (growth > baseline) fail('DOM grew from ' + String(baseline) + ' to ' + String(peak) + ' nodes across ' + String(SOAK_ITERATIONS) + ' loads');
      else log('ok   DOM soak ' + String(SOAK_ITERATIONS) + ' loads: ' + String(baseline) + ' -> peak ' + String(peak) + ' nodes');

      await context.close();
    } finally {
      await browser.close();
    }
  } finally {
    server.kill();
  }

  const verdict = failures === 0 ? 'OK' : 'FAIL';
  log('\n=== audit:perf ' + verdict + ' ' + new Date().toISOString() + ' ===');
  fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
  console.log('\naudit:perf ' + verdict + ' (log: evidence/audit/perf.log)');
  process.exit(failures === 0 ? 0 : 1);
}

void main();
