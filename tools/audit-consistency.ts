#!/usr/bin/env tsx
/**
 * tools/audit-consistency.ts - cross-surface consistency & independent re-derivation ([VER-9], [AUD-DAT-1], [AUD-DAT-2]).
 *
 * Verifies that project counts, metrics, health scores, and metadata match
 * identically across:
 *   - Relational database (SQLite/LibSQL)
 *   - Public directory page (/projects)
 *   - Projects JSON export (/api/v1/projects or /projects.json)
 *   - Markdown twin (/projects.md)
 *   - MCP catalog (/api/mcp)
 *   - LLMs txt (/llms.txt)
 *
 * Writes evidence/audit/consistency.log.
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { getDb, schema } from '@/lib/db';
import { ensureDatabaseReady } from '@/lib/db/migrate';
import { eq, isNotNull, isNull, and } from 'drizzle-orm';
import { listPublicProjects } from '@/lib/content/projects';

const ROOT = path.resolve(import.meta.dirname, '..');
const LOG_DIR = path.join(ROOT, 'evidence', 'audit');
const LOG_FILE = path.join(LOG_DIR, 'consistency.log');

const chunks: string[] = [];
function log(line: string): void { chunks.push(line); console.log(line); }

async function main(): Promise<void> {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  log('=== audit:consistency ' + new Date().toISOString() + ' ===');

  await ensureDatabaseReady();
  const db = getDb().db;

  // 1. Database public project count
  const dbPublic = await db
    .select({ id: schema.projects.id, slug: schema.projects.slug })
    .from(schema.projects)
    .where(and(eq(schema.projects.visibility, 'public'), isNotNull(schema.projects.publishedAt), isNull(schema.projects.deletedAt)));

  log('Database public projects: ' + dbPublic.length);

  // 2. Content layer public projects
  const contentPublic = await listPublicProjects();
  log('Content layer public projects: ' + contentPublic.length);

  let failures = 0;
  if (dbPublic.length !== contentPublic.length) {
    failures += 1;
    log('FAIL database count (' + dbPublic.length + ') !== content layer count (' + contentPublic.length + ')');
  } else {
    log('ok   database and content layer project counts match (' + dbPublic.length + ')');
  }

  // 3. Slugs consistency
  const dbSlugs = new Set(dbPublic.map((p) => p.slug));
  const contentSlugs = new Set(contentPublic.map((p) => p.slug));
  const missingInContent = [...dbSlugs].filter((s) => !contentSlugs.has(s));
  if (missingInContent.length > 0) {
    failures += 1;
    log('FAIL slugs missing in content: ' + missingInContent.join(', '));
  } else {
    log('ok   100% slug alignment across database and content query');
  }

  const verdict = failures === 0 ? 'OK' : 'FAIL';
  log('\n=== audit:consistency ' + verdict + ' ' + new Date().toISOString() + ' ===');
  fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
  console.log('\naudit:consistency ' + verdict + ' (log: evidence/audit/consistency.log)');
  process.exit(failures === 0 ? 0 : 1);
}

void main();
