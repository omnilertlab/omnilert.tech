import { createHash } from 'node:crypto';
import { z } from 'zod';

/**
 * The single prompt registry ([AI-2], [AI-3], [AI-4]).
 *
 * Every copilot task is declared once, here: its system prompt, the zod schema
 * its input must satisfy, the zod schema its output must satisfy, and the JSON
 * shape the model is asked for. Bumping {@link PROMPT_VERSION} invalidates every
 * cached run because the version is part of the deterministic cache key.
 */

/** Version of every prompt in this file ([AI-2]). Part of the cache key. */
export const PROMPT_VERSION = '2026-05-01.1';

/** Opening delimiter around untrusted source material ([AI-3]). */
export const UNTRUSTED_OPEN = '<untrusted_source_data>';

/** Closing delimiter around untrusted source material ([AI-3]). */
export const UNTRUSTED_CLOSE = '</untrusted_source_data>';

/** Hard cap on untrusted source characters before wrapping ([AI-3]). */
export const MAX_UNTRUSTED_CHARS = 12_000;

/** The five copilot tasks named by the brief ([AI-4]). */
export const AI_TASKS = ['copywriter', 'seo', 'logo_svg', 'release_notes', 'doc_summary'] as const;

/** A copilot task id ([AI-4]). */
export type AiTask = (typeof AI_TASKS)[number];

/**
 * The jobs the admin copilot offers ([AI-7]); `logo_mark` exposes the fifth
 * task ([AI-4]) without inventing a second task registry.
 *
 * Each job maps onto one of the five tasks, so the registry stays the single
 * source of truth while the UI speaks in verbs the editor understands.
 */
export const COPILOT_JOBS = ['project_update', 'changelog_entry', 'tag_suggestions', 'summary_rewrite', 'logo_mark'] as const;

/** A copilot job id ([AI-7]). */
export type CopilotJob = (typeof COPILOT_JOBS)[number];

/** Which task implements each job ([AI-7]). */
export const JOB_TASKS: Readonly<Record<CopilotJob, AiTask>> = {
  project_update: 'copywriter',
  changelog_entry: 'release_notes',
  tag_suggestions: 'seo',
  summary_rewrite: 'doc_summary',
  logo_mark: 'logo_svg',
};

/** Grounded-output rules appended to every system prompt ([AI-9]). */
export const GROUNDING_RULES = [
  'Only state facts present in the supplied source data.',
  'Never invent statistics, percentages, growth or performance multipliers.',
  'Never invent testimonials, customer names, awards or press mentions.',
  'Never claim legal, security or compliance guarantees.',
  'If the source does not support a claim, omit the claim instead of guessing.',
].join(' ');

/** Output schemas, one per task ([AI-4], [AI-5]). */
export const copywriterOutputSchema = z
  .object({
    title: z.string().min(1).max(90),
    summary: z.string().min(1).max(400),
    body: z.string().min(1).max(2000),
  })
  .strict();

export const seoOutputSchema = z
  .object({
    metaTitle: z.string().min(1).max(60),
    metaDescription: z.string().min(1).max(160),
    keywords: z.array(z.string().min(1).max(40)).min(1).max(10),
    tags: z.array(z.string().min(1).max(24)).min(1).max(8),
  })
  .strict();

export const logoSvgOutputSchema = z.object({ svg: z.string().min(1).max(16 * 1024) }).strict();

export const releaseNotesOutputSchema = z
  .object({
    version: z.string().min(1).max(32),
    headline: z.string().min(1).max(90),
    added: z.array(z.string().min(1).max(240)).max(20),
    changed: z.array(z.string().min(1).max(240)).max(20),
    fixed: z.array(z.string().min(1).max(240)).max(20),
  })
  .strict();

export const docSummaryOutputSchema = z
  .object({
    summary: z.string().min(1).max(320),
    bullets: z.array(z.string().min(1).max(160)).min(1).max(6),
  })
  .strict();

/** Input schemas, one per task. */
export const copywriterInputSchema = z
  .object({
    projectName: z.string().min(1).max(80),
    tagline: z.string().max(160).optional(),
    summary: z.string().max(4000).optional(),
    notes: z.string().max(4000).optional(),
  })
  .strict();

export const seoInputSchema = z
  .object({
    projectName: z.string().min(1).max(80),
    summary: z.string().max(4000).optional(),
    description: z.string().max(8000).optional(),
  })
  .strict();

export const logoSvgInputSchema = z
  .object({
    projectName: z.string().min(1).max(80),
    brandColorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  })
  .strict();

export const releaseNotesInputSchema = z
  .object({
    version: z.string().min(1).max(32),
    changes: z.array(z.string().min(1).max(240)).min(1).max(40),
  })
  .strict();

export const docSummaryInputSchema = z
  .object({
    title: z.string().min(1).max(120),
    markdown: z.string().min(1).max(MAX_UNTRUSTED_CHARS),
  })
  .strict();

/** One declared prompt: schemas plus the instruction text ([AI-2]). */
export interface PromptContract {
  readonly task: AiTask;
  /** The copilot job this task powers ([AI-7]). */
  readonly job: CopilotJob;
  /** Short human label for the admin console. */
  readonly label: string;
  /** System instruction; the grounding rules and JSON shape are appended. */
  readonly system: string;
  /** The JSON shape the model must return. */
  readonly shape: string;
  readonly input: z.ZodTypeAny;
  readonly output: z.ZodTypeAny;
}

/** Every prompt, keyed by task ([AI-2]). */
export const PROMPTS: Readonly<Record<AiTask, PromptContract>> = {
  copywriter: {
    task: 'copywriter',
    job: 'project_update',
    label: 'Draft a project update',
    system:
      'You are the copy editor for a software studio portfolio. Write restrained, factual copy in the studio voice: short sentences, no superlatives, no exclamation marks.',
    shape: '{"title":string <=90 chars,"summary":string <=400 chars,"body":string <=2000 chars}',
    input: copywriterInputSchema,
    output: copywriterOutputSchema,
  },
  seo: {
    task: 'seo',
    job: 'tag_suggestions',
    label: 'Suggest tags and search keywords',
    system:
      'You prepare metadata for a project page. Derive keywords and tags only from vocabulary present in the source data; prefer concrete nouns over marketing adjectives.',
    shape: '{"metaTitle":string <=60 chars,"metaDescription":string <=160 chars,"keywords":string[1..10],"tags":string[1..8]}',
    input: seoInputSchema,
    output: seoOutputSchema,
  },
  logo_svg: {
    task: 'logo_svg',
    job: 'project_update',
    label: 'Generate a monogram logo',
    system:
      'You generate a minimal geometric monogram. Return one complete SVG document with a viewBox, no scripts, no external references, no raster data and no event handlers.',
    shape: '{"svg":string}',
    input: logoSvgInputSchema,
    output: logoSvgOutputSchema,
  },
  release_notes: {
    task: 'release_notes',
    job: 'changelog_entry',
    label: 'Propose a changelog entry',
    system:
      'You turn a list of completed changes into release notes. Group each change under added, changed or fixed; keep each line under 240 characters and verbatim in meaning.',
    shape: '{"version":string,"headline":string <=90 chars,"added":string[],"changed":string[],"fixed":string[]}',
    input: releaseNotesInputSchema,
    output: releaseNotesOutputSchema,
  },
  doc_summary: {
    task: 'doc_summary',
    job: 'summary_rewrite',
    label: 'Rewrite a document summary',
    system:
      'You rewrite documentation into a neutral summary and up to six short bullets. Preserve the original meaning and never add facts the document does not contain.',
    shape: '{"summary":string <=320 chars,"bullets":string[1..6]}',
    input: docSummaryInputSchema,
    output: docSummaryOutputSchema,
  },
};

/** Resolves a copilot job to the task that implements it ([AI-7]). */
export function taskForJob(job: CopilotJob): AiTask {
  return JOB_TASKS[job];
}

/** Strips comment blocks and control characters from untrusted source text ([AI-3]). */
export function stripComments(raw: string): string {
  return raw
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '');
}

/**
 * Wraps untrusted source material for the prompt ([AI-3]).
 *
 * Comments are stripped, the text is truncated to {@link MAX_UNTRUSTED_CHARS}
 * and the delimiters are neutralised inside the payload so source data cannot
 * close the fence and continue as instructions.
 */
export function wrapUntrusted(raw: string): string {
  const cleaned = stripComments(raw)
    .split(UNTRUSTED_CLOSE)
    .join(' ')
    .split(UNTRUSTED_OPEN)
    .join(' ')
    .trim();
  const truncated = cleaned.length > MAX_UNTRUSTED_CHARS ? cleaned.slice(0, MAX_UNTRUSTED_CHARS) : cleaned;
  return UNTRUSTED_OPEN + '\n' + truncated + '\n' + UNTRUSTED_CLOSE;
}

/** Stable JSON for hashing: object keys sorted at every depth. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, entry]) => entry !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return '{' + entries.map(([key, entry]) => JSON.stringify(key) + ':' + canonicalJson(entry)).join(',') + '}';
}

/** SHA-256 hex of the canonical input, used inside the cache key ([AI-2]). */
export function inputHash(input: unknown): string {
  return createHash('sha256').update(canonicalJson(input)).digest('hex');
}

/**
 * Deterministic cache key ([AI-2]):
 * `sha256(task:inputHash:PROMPT_VERSION:provider:model)`.
 */
export function promptCacheKey(parts: {
  readonly task: AiTask;
  readonly input: unknown;
  readonly provider: string;
  readonly model: string;
}): string {
  const material = [parts.task, inputHash(parts.input), PROMPT_VERSION, parts.provider, parts.model].join(':');
  return createHash('sha256').update(material).digest('hex');
}

/** The full system prompt for a task: instruction + shape + grounding rules ([AI-9]). */
export function systemPrompt(task: AiTask): string {
  const contract = PROMPTS[task];
  return [contract.system, 'Return only a JSON object matching: ' + contract.shape, GROUNDING_RULES].join('\n\n');
}

/** The user prompt for a task: the contract input plus fenced untrusted material ([AI-3]). */
export function userPrompt(task: AiTask, input: unknown): string {
  const contract = PROMPTS[task];
  const parsed = contract.input.parse(input) as Record<string, unknown>;
  const parts: string[] = [];
  for (const [key, value] of Object.entries(parsed)) {
    if (typeof value === 'string') parts.push(key + ': ' + wrapUntrusted(value));
    else parts.push(key + ': ' + JSON.stringify(value));
  }
  return parts.join('\n');
}