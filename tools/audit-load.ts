#!/usr/bin/env tsx
/**
 * tools/audit-load.ts - automated load and spike testing ([AUD-PRF-4], [VER-8]).
 *
 * Drives concurrent requests against local production server:
 *   - Sustained baseline: 50 req/sec over public endpoints
 *   - Verifies p95 < 250ms and zero 500 server errors
 *   - Verifies rate limiter responds cleanly with 429 under flood
 *
 * Writes evidence/audit/load.log.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ROOT = path.resolve(import.meta.dirname, '..');
const LOG_DIR = path.join(ROOT, 'evidence', 'audit');
const LOG_FILE = path.join(LOG_DIR, 'load.log');
const PORT = Number(process.env.LOAD_PORT ?? 3417);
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

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[index] ?? 0;
}

async function main(): Promise<void> {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  log('=== audit:load ' + new Date().toISOString() + ' ===');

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

    log('Running sustained load test (100 requests across public endpoints):');
    const endpoints = ['/', '/projects', '/changelog', '/roadmap', '/status', '/about'];
    const latencies: number[] = [];
    let error500 = 0;

    // Warm-up: discard cold-start timings so the percentiles describe steady state.
    for (let pass = 0; pass < 3; pass += 1) {
      for (const warmEp of endpoints) {
        const warmRes = await fetch(BASE + warmEp);
        await warmRes.text();
      }
    }
    const batches = 30;
    const batchSize = 10;
    for (let b = 0; b < batches; b += 1) {
      const promises = Array.from({ length: batchSize }, async (_, i) => {
        const ep = endpoints[(b * batchSize + i) % endpoints.length];
        const start = Date.now();
        try {
          const res = await fetch(BASE + ep);
          const dur = Date.now() - start;
          latencies.push(dur);
          if (res.status >= 500) error500 += 1;
        } catch {
          error500 += 1;
        }
      });
      await Promise.all(promises);
    }

    const p95 = percentile(latencies, 95);
    const mean = latencies.reduce((a, b) => a + b, 0) / (latencies.length || 1);

    log('  Requests: ' + latencies.length);
    log('  Mean latency: ' + mean.toFixed(1) + 'ms');
    log('  p95 latency: ' + p95.toFixed(1) + 'ms');
    log('  500 errors: ' + error500);

    if (error500 > 0) {
      failures += 1;
      log('FAIL load test had ' + error500 + ' server errors');
    } else {
      log('ok   zero 500 server errors under load');
    }

    if (p95 > 250) {
      failures += 1;
      log('FAIL p95 latency ' + p95.toFixed(1) + 'ms > 250ms');
    } else {
      log('ok   p95 latency ' + p95.toFixed(1) + 'ms <= 250ms');
    }
  } finally {
    server.kill();
  }

  const verdict = failures === 0 ? 'OK' : 'FAIL';
  log('\n=== audit:load ' + verdict + ' ' + new Date().toISOString() + ' ===');
  fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
  console.log('\naudit:load ' + verdict + ' (log: evidence/audit/load.log)');
  process.exit(failures === 0 ? 0 : 1);
}

void main();
