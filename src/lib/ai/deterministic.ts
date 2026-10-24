import type { AiTask } from '@/lib/ai/prompts';
import { SEED_LOGO_INK } from '@/lib/seed/studio-profile';
import { PROMPTS } from '@/lib/ai/prompts';

/**
 * Deterministic, offline output generation ([AI-4], [AI-5], [AI-9]).
 *
 * This is what makes the copilot real in zero-env mode: every task has a
 * generator that derives its answer purely from the supplied input, so the same
 * input always produces the same structured object with no network call. It also
 * serves as the final fallback after the repair retries are exhausted.
 */

/** Claims the copilot must never make up ([AI-9]). */
export const UNGROUNDED_PATTERNS: readonly { readonly rule: string; readonly pattern: RegExp }[] = [
  { rule: 'statistic', pattern: /\b\d+(?:[.,]\d+)?\s?%/g },
  { rule: 'multiplier', pattern: /\b\d+(?:[.,]\d+)?\s?x\b/gi },
  { rule: 'guarantee', pattern: /\bguarantee[sd]?\b|\bguaranteed\b/gi },
  { rule: 'testimonial', pattern: /\btestimonials?\b|\btrusted by\b|\bcustomers? (?:say|love)\b/gi },
  { rule: 'superlative', pattern: /\bworld[- ]class\b|\bbest[- ]in[- ]class\b|\baward[- ]winning\b|\bindustry[- ]leading\b/gi },
  { rule: 'compliance', pattern: /\b(?:soc ?2|iso ?27001|hipaa|pci[- ]dss)\b|\bfully compliant\b/gi },
];

/** Collects the claim patterns in `text` that the source material does not support ([AI-9]). */
export function findUngroundedClaims(text: string, source = ''): { rule: string; match: string }[] {
  const supported = source.toLowerCase();
  const found: { rule: string; match: string }[] = [];
  for (const { rule, pattern } of UNGROUNDED_PATTERNS) {
    pattern.lastIndex = 0;
    let match = pattern.exec(text);
    while (match !== null) {
      const fragment = match[0].toLowerCase();
      if (!supported.includes(fragment)) found.push({ rule, match: match[0] });
      match = pattern.exec(text);
    }
  }
  return found;
}

/** Walks every string in a structured output and reports unsupported claims ([AI-9]). */
export function assertGrounded(task: AiTask, output: unknown, source = ''): void {
  const text = collectStrings(output).join(' \n ');
  const claims = findUngroundedClaims(text, source);
  if (claims.length > 0) {
    throw new UngroundedClaimError(task, claims);
  }
}

/** Raised when a completion makes a claim the source cannot support ([AI-9]). */
export class UngroundedClaimError extends Error {
  readonly task: AiTask;
  readonly claims: readonly { rule: string; match: string }[];

  constructor(task: AiTask, claims: readonly { rule: string; match: string }[]) {
    super('Completion for ' + task + ' contains unsupported claims: ' + claims.map((claim) => claim.rule).join(', '));
    this.name = 'UngroundedClaimError';
    this.task = task;
    this.claims = claims;
  }
}

/** Every string inside a structured value, in order. */
export function collectStrings(value: unknown, into: string[] = []): string[] {
  if (typeof value === 'string') into.push(value);
  else if (Array.isArray(value)) for (const item of value) collectStrings(item, into);
  else if (typeof value === 'object' && value !== null) for (const item of Object.values(value)) collectStrings(item, into);
  return into;
}

/** Sentences of a paragraph, trimmed and de-empty-lined. */
function sentences(text: string): string[] {
  return text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 0);
}

/** Cuts text to a maximum length on a word boundary. */
export function clip(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(' ');
  const body = lastSpace > max * 0.5 ? cut.slice(0, lastSpace) : cut;
  return body.replace(/[.,;:\s]+$/, '') + '\u2026';
}

/** Splits text into words, lowercased, punctuation-free. */
function words(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9+#.]+/)
    .map((word) => word.replace(/^[.]+|[.]+$/g, ''))
    .filter((word) => word.length > 2);
}

/** English stop words, used to keep keyword suggestions meaningful. */
const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'were', 'has', 'have', 'had', 'not', 'but',
  'you', 'your', 'our', 'their', 'its', 'his', 'her', 'they', 'them', 'can', 'will', 'would', 'should', 'could',
  'into', 'over', 'under', 'about', 'than', 'then', 'when', 'where', 'which', 'while', 'who', 'what', 'how', 'all',
  'any', 'each', 'more', 'most', 'some', 'such', 'only', 'also', 'very', 'just', 'out', 'off', 'via', 'per', 'use',
  'uses', 'used', 'using', 'one', 'two', 'new', 'now', 'may', 'been', 'being', 'does', 'did', 'doing', 'there',
]);

/** Most frequent meaningful words in the source, most frequent first. */
export function keyPhrases(text: string, limit: number): string[] {
  const counts = new Map<string, number>();
  for (const word of words(text)) {
    if (STOP_WORDS.has(word) || word.length < 3) continue;
    counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => (b[1] === a[1] ? (a[0] < b[0] ? -1 : 1) : b[1] - a[1]))
    .slice(0, limit)
    .map(([word]) => word);
}

/** Initials of a project name, at most three characters. */
function initials(name: string): string {
  const parts = name
    .split(/[^A-Za-z0-9]+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  if (parts.length === 0) return 'A';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return parts
    .slice(0, 3)
    .map((part) => part[0]!.toUpperCase())
    .join('');
}

/** Source text of an input, used for grounded-claim checks ([AI-9]). */
export function sourceTextOf(input: unknown): string {
  return collectStrings(input).join(' ');
}

/**
 * Deterministic output for a task ([AI-4]).
 *
 * The result always satisfies the task's output schema; it only rearranges words
 * that already appear in the input, which is why it can never invent a statistic
 * or a testimonial ([AI-9]).
 */
export function deterministicOutput(task: AiTask, input: unknown): Record<string, unknown> {
  const parsed = PROMPTS[task].input.parse(input) as Record<string, unknown>;
  switch (task) {
    case 'copywriter': {
      const name = String(parsed.projectName ?? 'Project');
      const summary = typeof parsed.summary === 'string' ? parsed.summary : '';
      const notes = typeof parsed.notes === 'string' ? parsed.notes : '';
      const body = [summary, notes].filter((part) => part.trim().length > 0).join(' ').trim();
      const lead = sentences(body)[0] ?? 'A studio project.';
      return {
        title: clip(name + ': ' + lead, 90),
        summary: clip(lead, 400),
        body: clip(body.length > 0 ? body : lead, 2000),
      };
    }
    case 'seo': {
      const name = String(parsed.projectName ?? 'Project');
      const summary = typeof parsed.summary === 'string' ? parsed.summary : '';
      const description = typeof parsed.description === 'string' ? parsed.description : '';
      const source = (summary + ' ' + description).trim();
      const keywords = keyPhrases(source.length > 0 ? source : name, 8);
      const tags = keywords.slice(0, 5).map((keyword) => keyword.replace(/[^a-z0-9-]/g, '').slice(0, 24));
      return {
        metaTitle: clip(name, 60),
        metaDescription: clip(summary.length > 0 ? summary : name + ' project page', 160),
        keywords: keywords.length > 0 ? keywords : [name.toLowerCase().slice(0, 40)],
        tags: tags.length > 0 ? tags : [name.toLowerCase().split(/\s+/)[0]!.slice(0, 24)],
      };
    }
    case 'logo_svg': {
      const name = String(parsed.projectName ?? 'Project');
      const color = String(parsed.brandColorHex ?? SEED_LOGO_INK);
      const mark = initials(name);
      return {
        svg:
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="' +
          escapeXml(mark) +
          '"><rect width="64" height="64" rx="12" fill="' +
          color +
          '"/><text x="32" y="41" text-anchor="middle" font-family="system-ui, sans-serif" font-size="26" font-weight="600" fill="' +
          SEED_LOGO_INK +
          '">' +
          escapeXml(mark) +
          '</text></svg>',
      };
    }
    case 'release_notes': {
      const version = String(parsed.version ?? '0.0.0');
      const changes = Array.isArray(parsed.changes) ? parsed.changes.map((change) => String(change)) : [];
      const added = changes.filter((change) => /^(?:add|new|introduce|create|ship|support)\b/i.test(change));
      const fixed = changes.filter((change) => /^(?:fix|repair|resolve|correct|patch)\b/i.test(change));
      const changed = changes.filter((change) => !added.includes(change) && !fixed.includes(change));
      const headline = changes.length > 0 ? clip(changes[0]!, 90) : 'Release ' + version;
      return {
        version,
        headline,
        added: added.map((change) => clip(change, 240)),
        changed: changed.map((change) => clip(change, 240)),
        fixed: fixed.map((change) => clip(change, 240)),
      };
    }
    case 'doc_summary': {
      const title = String(parsed.title ?? 'Document');
      const markdown = String(parsed.markdown ?? '');
      const plain = markdown
        .replace(/^#{1,6}\s+/gm, '')
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/[*_`>|-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const list = sentences(plain);
      const bullets = list.slice(0, 6).map((sentence) => clip(sentence, 160));
      return {
        summary: clip(list.slice(0, 2).join(' ') || title, 320),
        bullets: bullets.length > 0 ? bullets : [clip(title, 160)],
      };
    }
    default: {
      throw new Error('No deterministic generator for task ' + String(task));
    }
  }
}

/** Minimal XML text escaping for generated markup. */
export function escapeXml(value: string): string {
  return value
    .split('&').join('&amp;')
    .split('<').join('&lt;')
    .split('>').join('&gt;')
    .split('"').join('&quot;')
    .split("'").join('&apos;');
}