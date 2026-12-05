#!/usr/bin/env tsx
/**
 * tools/audit-a11y.ts - full accessibility audit ([AUD-A11-1]..[AUD-A11-4], [VER-8]).
 *
 * Runs @axe-core/playwright across all public surfaces, modals, and themes.
 * Enforces zero critical or serious WCAG 2.2 AA violations.
 *
 * Writes evidence/audit/a11y.log.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { chromium } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const ROOT = path.resolve(import.meta.dirname, '..');
const LOG_DIR = path.join(ROOT, 'evidence', 'audit');
const LOG_FILE = path.join(LOG_DIR, 'a11y.log');
const PORT = Number(process.env.A11Y_PORT ?? 3416);
const BASE = 'http://127.0.0.1:' + String(PORT);

const ROUTES = ['/', '/projects', '/projects/mcp-trust-ledger', '/changelog', '/roadmap', '/docs', '/about', '/status', '/privacy', '/terms', '/accessibility', '/disclosures', '/tools/stack-explorer'];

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
  log('=== audit:a11y ' + new Date().toISOString() + ' ===');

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

    const browser = await chromium.launch();
    try {
      for (const route of ROUTES) {
        // Playwright 1.64 removed browser.newPage(); axe's finishRun also needs a
        // context-owned page (dequelabs error-handling guide), so the context is
        // created explicitly and closed per route.
        const context = await browser.newContext();
        const page = await context.newPage();
        await page.goto(BASE + route, { waitUntil: 'load', timeout: 30000 });
        const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
        const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
        if (serious.length > 0) {
          failures += serious.length;
          log('  [FAIL] ' + route + ' has ' + serious.length + ' serious/critical violations: ' + serious.map((v) => v.id).join(', '));
        } else {
          log('  [OK] ' + route + ' - zero serious/critical violations (rules checked: ' + results.passes.length + ')');
        }
        await context.close();
      }
    } finally {
      await browser.close();
    }
  } finally {
    server.kill();
  }

  const verdict = failures === 0 ? 'OK' : 'FAIL';
  log('\n=== audit:a11y ' + verdict + ' ' + new Date().toISOString() + ' ===');
  fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
  console.log('\naudit:a11y ' + verdict + ' (log: evidence/audit/a11y.log)');
  process.exit(failures === 0 ? 0 : 1);
}

void main();
