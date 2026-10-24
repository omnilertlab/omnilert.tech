#!/usr/bin/env tsx
/**
 * tools/enrich.ts - run a copilot job from the terminal (`pnpm enrich`) ([AI-8]).
 *
 * Same `runCopilot` the API and the console use, so an enrichment run costs the
 * same, obeys the same budget and writes the same `ai_runs` row. Zero-env safe:
 * with no API key the deterministic local provider answers.
 *
 *   pnpm enrich --job=tag_suggestions --project=<projectId>
 *   pnpm enrich --job=project_update --input='{"bullet":"Shipped dark mode"}'
 *   pnpm enrich --job=tag_suggestions --input-file=evidence/enrich-input.json --json
 *   pnpm enrich --no-cache            # ignore a cached answer
 *   pnpm enrich --json                # machine-readable output
 */
import process from 'node:process';
import { getDb, resetDb } from '../src/lib/db/index';
import { ensureDatabaseReady } from '../src/lib/db/migrate';
import { createServiceContext } from '../src/lib/services/context';
import { getProjectById } from '../src/lib/services/projects';
import { COPILOT_JOBS, type CopilotJob } from '../src/lib/ai/prompts';
import fs from 'node:fs';
import { runCopilot } from '../src/lib/ai/run';
import { BudgetExceededError } from '../src/lib/ai/cost';

function flag(name: string): string | null {
  const prefix = '--' + name + '=';
  const match = process.argv.find((entry) => entry.startsWith(prefix));
  return match ? match.slice(prefix.length) : null;
}

function has(name: string): boolean {
  return process.argv.includes('--' + name);
}

function describe(error: unknown): string {
  if (error instanceof BudgetExceededError) {
    return 'daily budget exhausted ($' + error.spentUsd.toFixed(4) + ' of $' + error.budgetUsd.toFixed(2) + ')';
  }
  return error instanceof Error ? error.message : String(error);
}

async function main(): Promise<void> {
  const job = flag('job') ?? 'project_update';
  if (!COPILOT_JOBS.includes(job as CopilotJob)) {
    console.error('enrich FAIL - unknown job "' + job + '"; expected one of ' + COPILOT_JOBS.join(', '));
    process.exit(2);
  }
  const projectId = flag('project');
  const inputFile = flag('input-file');
  const rawInput = flag('input') ?? (inputFile === null ? null : fs.readFileSync(inputFile, 'utf8'));
  let input: unknown = {};
  if (rawInput !== null) {
    try {
      input = JSON.parse(rawInput);
    } catch {
      console.error('enrich FAIL - --input must be JSON');
      process.exit(2);
    }
  }
  await ensureDatabaseReady();
  const db = getDb().db;
  if (projectId !== null) {
    const project = await getProjectById(db, projectId, { includeDeleted: false });
    if (!project) {
      console.error('enrich FAIL - no project with id ' + projectId);
      getDb().close();
      resetDb();
      process.exit(1);
    }
    input = {
      ...(typeof input === 'object' && input !== null ? (input as Record<string, unknown>) : {}),
      slug: project.slug,
      name: project.name,
    };
  }
  const context = createServiceContext(db, { actor: { type: 'system', id: null, label: 'cli:enrich' } });
  try {
    const result = await runCopilot(context, {
      job: job as CopilotJob,
      input,
      ...(projectId === null ? {} : { projectId }),
      ...(has('no-cache') ? { useCache: false } : {}),
    });
    if (has('json')) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      console.log(
        'enrich OK - job=' + result.job +
          ' provider=' + result.provider +
          ' outcome=' + result.outcome +
          ' cost=$' + result.costUsd.toFixed(6) +
          ' latency=' + String(result.durationMs) + 'ms',
      );
      console.log(JSON.stringify(result.output, null, 2));
    }
    getDb().close();
    resetDb();
    process.exit(0);
  } catch (error) {
    console.error('enrich FAIL - ' + describe(error));
    getDb().close();
    resetDb();
    process.exit(1);
  }
}

main().catch((error: unknown) => {
  console.error('enrich FAIL - ' + describe(error));
  process.exit(1);
});