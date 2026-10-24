import 'server-only';
import type { ZodTypeAny } from 'zod';
import type { AiTask } from '@/lib/ai/prompts';

/**
 * Structured-output validation with repair retries ([AI-5]).
 *
 * A completion is only accepted when it parses as JSON *and* satisfies the task's
 * zod schema. A malformed answer is not thrown away: the issues are folded into a
 * repair instruction and the model gets another attempt, up to
 * {@link MAX_REPAIRS} times. Only when every attempt fails does the caller fall
 * back to the deterministic generator - a malformed answer can never crash a
 * request.
 */

/** How many repair attempts follow the first failure ([AI-5]). */
export const MAX_REPAIRS = 2;

/** One problem found while validating a completion. */
export interface ValidationIssue {
  readonly path: string;
  readonly message: string;
}

/** Result of parsing a raw completion. */
export type ParsedOutput =
  | { readonly ok: true; readonly value: unknown }
  | { readonly ok: false; readonly reason: 'invalid_json' | 'invalid_shape'; readonly issues: readonly ValidationIssue[] };

/** Parses a raw completion as a JSON object; a fenced block is unwrapped first. */
export function parseStructuredOutput(text: string): ParsedOutput {
  const trimmed = text.trim();
  const fenced = /^\`\`\`(?:json)?\s*([\s\S]*?)\s*\`\`\`$/.exec(trimmed);
  const candidate = fenced?.[1] ?? trimmed;
  let parsed: unknown;
  try {
    parsed = JSON.parse(candidate);
  } catch {
    return {
      ok: false,
      reason: 'invalid_json',
      issues: [{ path: '', message: 'Completion is not valid JSON' }],
    };
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return {
      ok: false,
      reason: 'invalid_shape',
      issues: [{ path: '', message: 'Completion must be a JSON object' }],
    };
  }
  return { ok: true, value: parsed };
}

/** Validates a parsed value against the task schema ([AI-5]). */
export function validateAgainstSchema(schema: ZodTypeAny, value: unknown): ParsedOutput {
  const result = schema.safeParse(value);
  if (result.success) return { ok: true, value: result.data };
  return {
    ok: false,
    reason: 'invalid_shape',
    issues: result.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
  };
}

/** The extra instruction appended to the user prompt for a repair attempt ([AI-5]). */
export function repairInstruction(issues: readonly ValidationIssue[]): string {
  const detail = issues
    .slice(0, 6)
    .map((issue) => (issue.path.length > 0 ? issue.path + ': ' + issue.message : issue.message))
    .join('; ');
  return 'Your previous answer was rejected. Fix these problems and return only the corrected JSON object: ' + detail;
}

/** Raised when every repair attempt failed ([AI-5]); callers fall back instead of crashing. */
export class OutputValidationError extends Error {
  readonly task: AiTask;
  readonly attempts: number;
  readonly issues: readonly ValidationIssue[];

  constructor(task: AiTask, attempts: number, issues: readonly ValidationIssue[]) {
    super('No valid output for ' + task + ' after ' + String(attempts) + ' attempt(s)');
    this.name = 'OutputValidationError';
    this.task = task;
    this.attempts = attempts;
    this.issues = issues;
  }
}

/** A completed, validated attempt. */
export interface RepairedOutput {
  readonly value: unknown;
  /** Total attempts made, including the first one. */
  readonly attempts: number;
  /** True when at least one repair attempt was needed. */
  readonly repaired: boolean;
  /** Issues seen on the attempts that were rejected. */
  readonly issues: readonly ValidationIssue[];
}

/**
 * Calls the model until its answer validates or the repair budget runs out.
 *
 * `call` receives the attempt number (0 is the first call) and the repair
 * instruction for attempts after the first, so the orchestrator owns how it is
 * appended to the prompt instead of this module guessing.
 */
export async function completeWithRepair(options: {
  readonly task: AiTask;
  readonly schema: ZodTypeAny;
  readonly call: (attempt: number, repair: string | null) => Promise<string>;
  readonly maxRepairs?: number;
}): Promise<RepairedOutput> {
  const maxRepairs = options.maxRepairs ?? MAX_REPAIRS;
  const issues: ValidationIssue[] = [];
  let repair: string | null = null;
  let attempt = 0;
  for (;;) {
    const raw = await options.call(attempt, repair);
    const parsed = parseStructuredOutput(raw);
    const checked = parsed.ok ? validateAgainstSchema(options.schema, parsed.value) : parsed;
    if (checked.ok) {
      return { value: checked.value, attempts: attempt + 1, repaired: attempt > 0, issues };
    }
    issues.push(...checked.issues);
    if (attempt >= maxRepairs) {
      throw new OutputValidationError(options.task, attempt + 1, issues);
    }
    repair = repairInstruction(checked.issues);
    attempt += 1;
  }
}
