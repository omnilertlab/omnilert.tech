import type { NewProjectDocRow } from '@/lib/db/schema';

/**
 * Studio-wide documentation guides: 12 long-form pages rendered on /docs.
 * They describe contracts (API, security, operations) that later phases implement.
 */
export interface SeedGuide {
  readonly slug: string;
  readonly title: string;
  readonly summary: string;
  readonly section: 'guide' | 'reference' | 'concept' | 'operations';
  readonly sortOrder: number;
  readonly bodyMarkdown: string;
}

const SECTION_TITLES = ['Overview', 'Contract', 'Usage', 'Operations'] as const;

function body(title: string, paragraphs: readonly string[]): string {
  const sections = paragraphs
    .map((text, index) => '## ' + (SECTION_TITLES[index % SECTION_TITLES.length] ?? 'Details') + '\n\n' + text)
    .join('\n\n');
  return '# ' + title + '\n\n' + sections + '\n';
}

export const SEED_GUIDES: readonly SeedGuide[] = [
  {
    slug: 'getting-started',
    title: 'Getting started with the studio API',
    summary: 'A ten-minute tour of the public API, authentication scopes and rate limits.',
    section: 'guide',
    sortOrder: 1,
    bodyMarkdown: body('Getting started with the studio API', [
      'The studio API exposes projects, releases, roadmap items and documentation as JSON.',
      'Public endpoints require no credentials; write endpoints require a scoped bearer token.',
      'Every response includes an entity tag so clients can revalidate cheaply.',
    ]),
  },
  {
    slug: 'authentication',
    title: 'Authentication and scopes',
    summary: 'Session cookies for humans, scoped tokens for machines, CSRF for mutations.',
    section: 'guide',
    sortOrder: 2,
    bodyMarkdown: body('Authentication and scopes', [
      'Browsers authenticate with an HttpOnly session cookie plus a CSRF token on mutating requests.',
      'Machines authenticate with scoped bearer tokens; scopes are read, write, publish and admin.',
      'Tokens are hashed at rest and shown exactly once at creation time.',
    ]),
  },
  {
    slug: 'rate-limits',
    title: 'Rate limits',
    summary: 'Window sizes, headers and structured 429 responses.',
    section: 'reference',
    sortOrder: 3,
    bodyMarkdown: body('Rate limits', [
      'Rate limits are applied per token or per session over a sliding window.',
      'Responses include the remaining budget and the reset instant.',
      'Exceeding a limit returns a 429 envelope with a retry-after hint; it is never a silent failure.',
    ]),
  },
  {
    slug: 'errors',
    title: 'Error envelopes',
    summary: 'One error shape across HTML, JSON and Markdown surfaces.',
    section: 'reference',
    sortOrder: 4,
    bodyMarkdown: body('Error envelopes', [
      'Errors return a stable code, a human message and a request id for correlation.',
      'Validation failures list the offending fields with a remediation hint.',
      'Stack traces are never included in production responses.',
    ]),
  },
  {
    slug: 'markdown-routes',
    title: 'Markdown routes',
    summary: 'Fetch token-budgeted Markdown for any public surface.',
    section: 'guide',
    sortOrder: 5,
    bodyMarkdown: body('Markdown routes', [
      'Append a Markdown extension to any public route to receive a token-budgeted document.',
      'Pass a section parameter to narrow the response, or a token budget to truncate deterministically.',
      'Markdown output mirrors the HTML content exactly; nothing is invented for agents.',
    ]),
  },
  {
    slug: 'webhooks',
    title: 'Webhook delivery',
    summary: 'Signature headers, idempotency keys and retry policy.',
    section: 'guide',
    sortOrder: 6,
    bodyMarkdown: body('Webhook delivery', [
      'Each delivery carries a timestamp and an HMAC-SHA256 signature over the raw body.',
      'Receivers should reject timestamps outside a five-minute tolerance and deduplicate by idempotency key.',
      'Failures retry with exponential backoff and are recorded with the response status.',
    ]),
  },
  {
    slug: 'data-model',
    title: 'Data model',
    summary: 'Projects, divisions, releases, roadmap items and documentation.',
    section: 'concept',
    sortOrder: 7,
    bodyMarkdown: body('Data model', [
      'A division groups projects; a project owns releases, roadmap items, documentation and relationships.',
      'Public visibility requires a public flag, a publish timestamp and no soft delete.',
      'Derived metrics such as health score are computed from stored signals, never stored twice.',
    ]),
  },
  {
    slug: 'health-scores',
    title: 'Health scores',
    summary: 'How the deterministic health score and grade are computed.',
    section: 'concept',
    sortOrder: 8,
    bodyMarkdown: body('Health scores', [
      'The score weights uptime, activity, documentation and release cadence.',
      'Scores are integers from 0 to 100 and grades band them from A to F.',
      'The computation is pure: identical inputs always produce identical output.',
    ]),
  },
  {
    slug: 'analytics',
    title: 'Cookieless analytics',
    summary: 'Daily rollups, salt rotation and retention.',
    section: 'concept',
    sortOrder: 9,
    bodyMarkdown: body('Cookieless analytics', [
      'Events are hashed with a daily rotating salt before aggregation.',
      'Only daily aggregate rows are stored; raw identifiers never reach disk.',
      'Retention defaults to 180 days and is enforced by a scheduled deletion.',
    ]),
  },
  {
    slug: 'backup-restore',
    title: 'Backup and restore',
    summary: 'Transactional snapshots with checksum manifests.',
    section: 'operations',
    sortOrder: 10,
    bodyMarkdown: body('Backup and restore', [
      'Backups copy the database inside a transaction so the snapshot is consistent.',
      'A manifest records a SHA-256 digest per file and is verified before restore.',
      'Restore is refused when a digest does not match, rather than importing partial data.',
    ]),
  },
  {
    slug: 'deployment',
    title: 'Deployment runbook',
    summary: 'Zero-environment first launch plus live-mode switches.',
    section: 'operations',
    sortOrder: 11,
    bodyMarkdown: body('Deployment runbook', [
      'A fresh clone runs with no environment variables and seeds itself on first read.',
      'Live mode is opt-in per subsystem: database, cache, media, email, AI and GitHub.',
      'Health endpoints report degraded when live traffic would run on development keys.',
    ]),
  },
  {
    slug: 'accessibility',
    title: 'Accessibility conformance',
    summary: 'WCAG 2.2 AA commitments across every surface.',
    section: 'concept',
    sortOrder: 12,
    bodyMarkdown: body('Accessibility conformance', [
      'Every page is keyboard navigable with a visible focus indicator.',
      'Contrast ratios are verified for both themes in automated checks.',
      'Motion respects the reduced-motion preference and never blocks content.',
    ]),
  },
];

/**
 * Studio guides as `project_docs` rows with `projectId = null` ([PUB-11]).
 *
 * Deterministic ids, so reseeding is idempotent and a guide link never changes
 * between environments.
 */
export function buildGuideRows(now: number): NewProjectDocRow[] {
  return SEED_GUIDES.map((guide) => ({
    id: 'doc__guide_' + guide.slug,
    projectId: null,
    slug: guide.slug,
    title: guide.title,
    summary: guide.summary,
    bodyMarkdown: guide.bodyMarkdown,
    section: guide.section,
    sortOrder: guide.sortOrder,
    isPublished: true,
    tokenEstimate: Math.ceil(guide.bodyMarkdown.length / 4),
    createdAt: now,
    updatedAt: now,
  }));
}

export function findGuide(slug: string): SeedGuide | null {
  return SEED_GUIDES.find((guide) => guide.slug === slug) ?? null;
}
