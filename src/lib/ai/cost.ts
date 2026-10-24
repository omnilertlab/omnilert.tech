import 'server-only';
import { and, eq, gte, sum } from 'drizzle-orm';
import { aiRuns, siteSettings } from '@/lib/db/schema';
import type { DbExecutor } from '@/lib/db';
import type { Clock } from '@/lib/types';
import { systemClock } from '@/lib/types';
import { estimateTokens } from '@/lib/math';

/**
 * Daily USD cost guard ([AI-6]).
 *
 * The guard is deliberately pessimistic: it estimates the cost of the call it is
 * about to make, adds the spend already recorded for the current UTC day, and
 * refuses the call when the sum would exceed the budget. Nothing is charged by
 * refusing, and the refusal happens before the provider is invoked.
 */

/** USD per one million tokens, by model family ([AI-6]). */
export const MODEL_PRICING: Readonly<Record<string, { input: number; output: number }>> = {
  'mock-deterministic': { input: 0, output: 0 },
  'gpt-4o-mini': { input: 0.15, output: 0.6 },
  'gpt-4o': { input: 2.5, output: 10 },
  'claude-3-5-haiku-latest': { input: 0.8, output: 4 },
  'claude-3-5-sonnet-latest': { input: 3, output: 15 },
  'llama-3.3-70b-versatile': { input: 0.59, output: 0.79 },
};

/** Fallback price for a model the table does not know: priced like a frontier model. */
export const UNKNOWN_MODEL_PRICING = { input: 5, output: 15 } as const;

/** Output-token ceiling per task, used for estimation and requests. */
export const MAX_OUTPUT_TOKENS = 1200;

/** Pricing for a model id, falling back to the conservative default. */
export function pricingFor(model: string): { input: number; output: number } {
  return MODEL_PRICING[model] ?? UNKNOWN_MODEL_PRICING;
}

/** USD cost of a single call, rounded to six decimals. */
export function estimateCostUsd(model: string, promptTokens: number, completionTokens: number): number {
  const pricing = pricingFor(model);
  const cost = (promptTokens / 1_000_000) * pricing.input + (completionTokens / 1_000_000) * pricing.output;
  return Math.round(cost * 1_000_000) / 1_000_000;
}

/** Worst-case cost of an upcoming call, before it is made ([AI-6]). */
export function estimateUpcomingCostUsd(model: string, promptText: string): number {
  return estimateCostUsd(model, estimateTokens(promptText), MAX_OUTPUT_TOKENS);
}

/** Start of the current UTC day, in epoch milliseconds. */
export function utcDayStart(now: Date): number {
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
}

/** Sum of `ai_runs.cost_usd` recorded since the start of the UTC day ([AI-6]). */
export async function dailySpendUsd(db: DbExecutor, now: Date): Promise<number> {
  const rows = await db
    .select({ total: sum(aiRuns.costUsd) })
    .from(aiRuns)
    .where(and(gte(aiRuns.createdAt, utcDayStart(now)), eq(aiRuns.status, 'succeeded')));
  const total = rows[0]?.total ?? 0;
  return Math.round(Number(total) * 1_000_000) / 1_000_000;
}

/** Reads `site_settings.ai_daily_budget_usd`, falling back to the environment value ([AI-6]). */
export async function dailyBudgetUsd(db: DbExecutor, fallbackUsd: number): Promise<number> {
  const rows = await db.select({ budget: siteSettings.aiDailyBudgetUsd }).from(siteSettings).limit(1);
  const budget = rows[0]?.budget;
  return typeof budget === 'number' && budget > 0 ? budget : fallbackUsd;
}

/** Raised before a live call that would exceed the daily budget ([AI-6]). */
export class BudgetExceededError extends Error {
  readonly code = 'ai_budget_exceeded';
  readonly spentUsd: number;
  readonly budgetUsd: number;
  readonly estimatedUsd: number;

  constructor(spentUsd: number, budgetUsd: number, estimatedUsd: number) {
    super(
      'Daily AI budget reached: spent ' +
        spentUsd.toFixed(4) +
        ' USD, next call about ' +
        estimatedUsd.toFixed(4) +
        ' USD, budget ' +
        budgetUsd.toFixed(2) +
        ' USD',
    );
    this.name = 'BudgetExceededError';
    this.spentUsd = spentUsd;
    this.budgetUsd = budgetUsd;
    this.estimatedUsd = estimatedUsd;
  }
}

/** The decision the guard returns when the call may proceed. */
export interface BudgetDecision {
  readonly allowed: boolean;
  readonly spentUsd: number;
  readonly budgetUsd: number;
  readonly estimatedUsd: number;
}

/**
 * Decides whether a call may proceed ([AI-6]).
 *
 * Offline calls cost nothing and are always allowed, so the copilot keeps
 * working in zero-env mode even after a live budget is exhausted.
 */
export async function checkBudget(options: {
  readonly db: DbExecutor;
  readonly clock?: Clock;
  readonly fallbackBudgetUsd: number;
  readonly live: boolean;
  readonly model: string;
  readonly promptText: string;
}): Promise<BudgetDecision> {
  const now = (options.clock ?? systemClock)();
  const budgetUsd = await dailyBudgetUsd(options.db, options.fallbackBudgetUsd);
  const spentUsd = await dailySpendUsd(options.db, now);
  const estimatedUsd = options.live ? estimateUpcomingCostUsd(options.model, options.promptText) : 0;
  const allowed = !options.live || spentUsd + estimatedUsd <= budgetUsd;
  return { allowed, spentUsd, budgetUsd, estimatedUsd };
}

/** Throws {@link BudgetExceededError} when the decision forbids the call ([AI-6]). */
export function assertWithinBudget(decision: BudgetDecision): void {
  if (!decision.allowed) {
    throw new BudgetExceededError(decision.spentUsd, decision.budgetUsd, decision.estimatedUsd);
  }
}