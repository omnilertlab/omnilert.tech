import 'server-only';
import { and, desc, eq } from 'drizzle-orm';
import type { ZodTypeAny } from 'zod';
import { ZodError } from 'zod';
import { aiRuns } from '@/lib/db/schema';
import type { DbExecutor } from '@/lib/db';
import { createId } from '@/lib/ids';
import { getConfig } from '@/lib/config';
import { nowMs, type ServiceContext } from '@/lib/services/context';
import { recordAudit } from '@/lib/services/audit';
import type { AiTask, CopilotJob } from '@/lib/ai/prompts';
import {
  MAX_UNTRUSTED_CHARS,
  PROMPTS,
  PROMPT_VERSION,
  promptCacheKey,
  systemPrompt,
  taskForJob,
  userPrompt,
} from '@/lib/ai/prompts';
import { checkBudget, BudgetExceededError, estimateCostUsd, MAX_OUTPUT_TOKENS } from '@/lib/ai/cost';
import { completeWithRepair, MAX_REPAIRS, OutputValidationError } from '@/lib/ai/repair';
import { assertGrounded, deterministicOutput, sourceTextOf } from '@/lib/ai/deterministic';
import { createProvider, type AiProvider, type FetchLike } from '@/lib/ai/providers';
import { redactedJson } from '@/lib/ai/redact';
import { sanitizeSvg } from '@/lib/security/sanitize-svg';

/**
 * The copilot runner ([AI-2], [AI-5], [AI-6], [AI-9]).
 *
 * One request does the same thing every time, whatever the provider is:
 *
 *  1. validate the contract input;
 *  2. compute the deterministic cache key and reuse an identical successful run;
 *  3. ask the cost guard for permission (live providers only) *before* the call;
 *  4. call the model, validating and repairing the answer up to twice;
 *  5. sanitise the result (SVG allowlist) and prove it makes no ungrounded claim;
 *  6. record an `ai_runs` row and an `audit_logs` row - or fall back to the
 *     deterministic generator, which is still recorded and audited.
 */

/** Why a run fell back to the deterministic generator. */
export type FallbackReason = 'invalid_output' | 'provider_error';

/** Outcome recorded on the `ai_runs` row. */
export type AiRunStatus = 'succeeded' | 'fallback' | 'blocked';

/** Raise for a request the contract rejects; handlers map it to 422. */
export class AiRequestError extends Error {
  readonly code = 'invalid_ai_input';
  readonly issues: readonly { path: string; message: string }[];

  constructor(task: AiTask, issues: readonly { path: string; message: string }[]) {
    super('Invalid input for AI task ' + task);
    this.name = 'AiRequestError';
    this.issues = issues;
  }
}

/** A completed copilot request. */
export interface CopilotResult {
  /** `ai_runs.id`; null only when the request was served from cache. */
  readonly runId: string | null;
  readonly task: AiTask;
  readonly job: CopilotJob;
  readonly provider: string;
  readonly model: string;
  readonly mode: 'live' | 'mock';
  readonly outcome: 'succeeded' | 'cached' | 'fallback';
  readonly output: Record<string, unknown>;
  readonly cached: boolean;
  readonly repaired: boolean;
  readonly attempts: number;
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly costUsd: number;
  readonly durationMs: number;
  readonly cacheKey: string;
  readonly promptVersion: string;
  readonly fallbackReason?: FallbackReason;
}

/** Options for {@link runCopilot}. */
export interface CopilotOptions {
  readonly job: CopilotJob;
  readonly input: unknown;
  readonly projectId?: string | null;
  /** Injected provider, so tests drive live paths without a socket. */
  readonly provider?: AiProvider;
  readonly fetch?: FetchLike;
  /** Disable the cache (used by the CLI runner when re-running on purpose). */
  readonly useCache?: boolean;
  readonly maxRepairs?: number;
}

/** Resolves the provider from configuration, honouring an injected one ([AI-1]). */
function resolveProvider(options: CopilotOptions): AiProvider {
  if (options.provider) return options.provider;
  const config = getConfig();
  const provider = config.modes.ai === 'live' ? (config.aiProvider ?? 'mock') : 'mock';
  const apiKey =
    provider === 'groq' ? config.raw.GROQ_API_KEY : provider === 'openai' ? config.raw.OPENAI_API_KEY : provider === 'anthropic' ? config.raw.ANTHROPIC_API_KEY : undefined;
  return createProvider({
    provider,
    model: config.raw.AI_MODEL,
    ...(apiKey ? { apiKey } : {}),
    ...(options.fetch ? { fetch: options.fetch } : {}),
  });
}

/** Applies the per-task post-processing the brief requires ([AI-4], [AI-9]). */
function finaliseOutput(task: AiTask, value: unknown, input: unknown): Record<string, unknown> {
  const output = { ...(value as Record<string, unknown>) };
  if (task === 'logo_svg') {
    const raw = typeof output.svg === 'string' ? output.svg : '';
    const sanitized = sanitizeSvg(raw);
    if (!sanitized.ok || sanitized.svg === null) {
      throw new OutputValidationError(task, 1, [{ path: 'svg', message: 'SVG failed the allowlist sanitiser' }]);
    }
    output.svg = sanitized.svg;
  }
  assertGrounded(task, output, sourceTextOf(input));
  return output;
}

/** Builds the deterministic answer for a task, sanitising it the same way ([AI-5]). */
function fallbackOutput(task: AiTask, input: unknown): Record<string, unknown> {
  return finaliseOutput(task, deterministicOutput(task, input), input);
}

/** Inserts one `ai_runs` row ([AI-2], [AI-6]). */
async function recordRun(
  context: ServiceContext,
  row: {
    readonly projectId: string | null;
    readonly kind: AiTask;
    readonly provider: string;
    readonly model: string;
    readonly mode: 'live' | 'mock';
    readonly cacheKey: string;
    readonly promptTokens: number;
    readonly completionTokens: number;
    readonly costUsd: number;
    readonly status: AiRunStatus;
    readonly request: unknown;
    readonly response: unknown;
    readonly errorMessage: string;
    readonly durationMs: number;
  },
): Promise<string> {
  const id = createId(nowMs(context));
  await context.db.insert(aiRuns).values({
    id,
    projectId: row.projectId,
    kind: row.kind,
    provider: row.provider,
    model: row.model,
    mode: row.mode,
    cacheKey: row.cacheKey,
    promptTokens: row.promptTokens,
    completionTokens: row.completionTokens,
    costUsd: row.costUsd,
    status: row.status,
    requestJson: redactedJson(row.request),
    responseJson: redactedJson(row.response),
    errorMessage: row.errorMessage.slice(0, 500),
    actorLabel: context.actor.label,
    durationMs: row.durationMs,
    createdAt: nowMs(context),
  });
  return id;
}

/** Most recent successful run for a cache key ([AI-2]). */
async function findCachedRun(db: DbExecutor, cacheKey: string): Promise<{ id: string; responseJson: string; promptTokens: number; completionTokens: number; provider: string; model: string; mode: string } | null> {
  const rows = await db
    .select({
      id: aiRuns.id,
      responseJson: aiRuns.responseJson,
      promptTokens: aiRuns.promptTokens,
      completionTokens: aiRuns.completionTokens,
      provider: aiRuns.provider,
      model: aiRuns.model,
      mode: aiRuns.mode,
    })
    .from(aiRuns)
    .where(and(eq(aiRuns.cacheKey, cacheKey), eq(aiRuns.status, 'succeeded')))
    .orderBy(desc(aiRuns.createdAt))
    .limit(1);
  return rows[0] ?? null;
}

/** Reads a cached response back into a result ([AI-2]). */
function cachedResult(
  task: AiTask,
  job: CopilotJob,
  cacheKey: string,
  cached: { id: string; responseJson: string; promptTokens: number; completionTokens: number; provider: string; model: string; mode: string },
): CopilotResult {
  const stored = JSON.parse(cached.responseJson) as { output?: Record<string, unknown> };
  return {
    runId: cached.id,
    task,
    job,
    provider: cached.provider,
    model: cached.model,
    mode: cached.mode === 'live' ? 'live' : 'mock',
    outcome: 'cached',
    output: stored.output ?? {},
    cached: true,
    repaired: false,
    attempts: 0,
    promptTokens: cached.promptTokens,
    completionTokens: cached.completionTokens,
    costUsd: 0,
    durationMs: 0,
    cacheKey,
    promptVersion: PROMPT_VERSION,
  };
}

/**
 * Runs one copilot request ([AI-2], [AI-4], [AI-5], [AI-6]).
 *
 * Never throws for a bad completion: when the model cannot produce valid output
 * the deterministic generator answers instead and the fallback is recorded.
 * It does throw for invalid *input* ({@link AiRequestError}) and for a live call
 * the cost guard refuses ({@link BudgetExceededError}).
 */
export async function runCopilot(context: ServiceContext, options: CopilotOptions): Promise<CopilotResult> {
  const task = taskForJob(options.job);
  const contract = PROMPTS[task];
  const parsedInput = contract.input.safeParse(options.input);
  if (!parsedInput.success) {
    throw new AiRequestError(
      task,
      parsedInput.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
    );
  }
  const input = parsedInput.data as Record<string, unknown>;
  const provider = resolveProvider(options);
  const model = provider.model;
  const mode: 'live' | 'mock' = provider.live ? 'live' : 'mock';
  const cacheKey = promptCacheKey({ task, input, provider: provider.id, model });
  const startedAt = Date.now();

  if (options.useCache !== false) {
    const cached = await findCachedRun(context.db, cacheKey);
    if (cached) {
      // A cache hit spends nothing, but it is still a decision worth recording
      // alongside the run that produced the answer ([AI-2]).
      await recordAudit(context.db, context, {
        action: 'ai.cache_hit',
        entityType: 'ai_run',
        entityId: cached.id,
        metadata: { task, job: options.job, cacheKey, provider: cached.provider, model: cached.model },
      });
      return cachedResult(task, options.job, cacheKey, cached);
    }
  }

  const system = systemPrompt(task);
  const baseUser = userPrompt(task, input);
  const promptText = system + '\n' + baseUser;

  // The guard runs before the call ([AI-6]): a live call that would exceed the
  // day's budget is refused, and the refusal itself is recorded.
  if (mode === 'live') {
    const decision = await checkBudget({
      db: context.db,
      clock: context.clock,
      fallbackBudgetUsd: getConfig().raw.AI_DAILY_BUDGET_USD,
      live: true,
      model,
      promptText,
    });
    if (!decision.allowed) {
      const blocked = new BudgetExceededError(decision.spentUsd, decision.budgetUsd, decision.estimatedUsd);
      const runId = await recordRun(context, {
        projectId: options.projectId ?? null,
        kind: task,
        provider: provider.id,
        model,
        mode,
        cacheKey,
        promptTokens: 0,
        completionTokens: 0,
        costUsd: 0,
        status: 'blocked',
        request: { task, job: options.job, input },
        response: {},
        errorMessage: blocked.message,
        durationMs: Date.now() - startedAt,
      });
      await recordAudit(context.db, context, {
        action: 'ai.blocked',
        entityType: 'ai_run',
        entityId: runId,
        metadata: { task, job: options.job, spentUsd: decision.spentUsd, budgetUsd: decision.budgetUsd },
      });
      throw blocked;
    }
  }

  const usage = { promptTokens: 0, completionTokens: 0 };
  let repairedOutput: { value: Record<string, unknown>; attempts: number; repaired: boolean } | null = null;
  let fallbackReason: FallbackReason | null = null;
  let failureMessage = '';

  try {
    const repaired = await completeWithRepair({
      task,
      schema: contract.output as ZodTypeAny,
      maxRepairs: options.maxRepairs ?? MAX_REPAIRS,
      call: async (attempt, repair) => {
        const user = repair ? baseUser + '\n\n' + repair : baseUser;
        const answer = await provider.complete({
          task,
          input,
          system,
          user,
          model,
          maxTokens: MAX_OUTPUT_TOKENS,
        });
        usage.promptTokens = answer.promptTokens;
        usage.completionTokens = answer.completionTokens;
        return answer.text;
      },
    });
    repairedOutput = { value: finaliseOutput(task, repaired.value, input), attempts: repaired.attempts, repaired: repaired.repaired };
  } catch (error) {
    fallbackReason = error instanceof OutputValidationError || error instanceof ZodError ? 'invalid_output' : 'provider_error';
    failureMessage = error instanceof Error ? error.message : 'unknown provider failure';
  }

  const durationMs = Math.max(0, Date.now() - startedAt);
  const promptTokens = usage.promptTokens;
  const completionTokens = usage.completionTokens;
  const costUsd = mode === 'live' ? estimateCostUsd(model, promptTokens, completionTokens) : 0;

  if (repairedOutput) {
    const runId = await recordRun(context, {
      projectId: options.projectId ?? null,
      kind: task,
      provider: provider.id,
      model,
      mode,
      cacheKey,
      promptTokens,
      completionTokens,
      costUsd,
      status: 'succeeded',
      request: { task, job: options.job, input, promptVersion: PROMPT_VERSION },
      response: { output: repairedOutput.value, attempts: repairedOutput.attempts, repaired: repairedOutput.repaired },
      errorMessage: '',
      durationMs,
    });
    await recordAudit(context.db, context, {
      action: 'ai.run',
      entityType: 'ai_run',
      entityId: runId,
      metadata: {
        task,
        job: options.job,
        provider: provider.id,
        model,
        mode,
        promptTokens,
        completionTokens,
        costUsd,
        attempts: repairedOutput.attempts,
        repaired: repairedOutput.repaired,
        cacheKey,
      },
    });
    return {
      runId,
      task,
      job: options.job,
      provider: provider.id,
      model,
      mode,
      outcome: 'succeeded',
      output: repairedOutput.value,
      cached: false,
      repaired: repairedOutput.repaired,
      attempts: repairedOutput.attempts,
      promptTokens,
      completionTokens,
      costUsd,
      durationMs,
      cacheKey,
      promptVersion: PROMPT_VERSION,
    };
  }

  // Fallback: the deterministic generator answers, and the run is recorded with
  // the reason the model was not used ([AI-5]).
  const output: Record<string, unknown> = fallbackOutput(task, input);
  const runId = await recordRun(context, {
    projectId: options.projectId ?? null,
    kind: task,
    provider: provider.id,
    model,
    mode,
    cacheKey,
    promptTokens,
    completionTokens,
    costUsd,
    status: 'fallback',
    request: { task, job: options.job, input, promptVersion: PROMPT_VERSION },
    response: { output, fallbackReason },
    errorMessage: failureMessage,
    durationMs,
  });
  await recordAudit(context.db, context, {
    action: 'ai.fallback',
    entityType: 'ai_run',
    entityId: runId,
    metadata: { task, job: options.job, provider: provider.id, model, fallbackReason },
  });
  return {
    runId,
    task,
    job: options.job,
    provider: provider.id,
    model,
    mode,
    outcome: 'fallback',
    output,
    cached: false,
    repaired: false,
    attempts: 1,
    promptTokens,
    completionTokens,
    costUsd,
    durationMs,
    cacheKey,
    promptVersion: PROMPT_VERSION,
    fallbackReason: fallbackReason ?? 'invalid_output',
  };
}

/** Recent runs, newest first, for the admin console ([AI-7]). */
export async function listAiRuns(db: DbExecutor, options: { limit?: number; projectId?: string } = {}): Promise<
  { id: string; kind: string; provider: string; model: string; mode: string; status: string; costUsd: number; durationMs: number; createdAt: number }[]
> {
  const limit = Math.min(Math.max(options.limit ?? 20, 1), 100);
  const query = db
    .select({
      id: aiRuns.id,
      kind: aiRuns.kind,
      provider: aiRuns.provider,
      model: aiRuns.model,
      mode: aiRuns.mode,
      status: aiRuns.status,
      costUsd: aiRuns.costUsd,
      durationMs: aiRuns.durationMs,
      createdAt: aiRuns.createdAt,
    })
    .from(aiRuns)
    .orderBy(desc(aiRuns.createdAt))
    .limit(limit);
  if (options.projectId) return query.where(eq(aiRuns.projectId, options.projectId));
  return query;
}

/** Prompt limits re-exported so callers can pre-trim source material ([AI-3]). */
export const UNTRUSTED_CHAR_LIMIT = MAX_UNTRUSTED_CHARS;