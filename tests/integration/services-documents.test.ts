/**
 * P3 service proof [PRJ-7]: documentation tree CRUD, publish toggle, token
 * estimate maintenance and per-project slug uniqueness against a real DB.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { auditLogs, projectDocs } from '@/lib/db/schema';
import { createProject } from '@/lib/services/projects';
import {
  countPublishedDocs,
  createDoc,
  deleteDoc,
  docStats,
  getDocById,
  getDocBySlug,
  getDocTree,
  listDocs,
  reorderDocs,
  setDocPublished,
  updateDoc,
} from '@/lib/services/documents';
import { estimateTokens } from '@/lib/math';
import { isServiceError } from '@/lib/services/errors';
import { createHarness, projectInput, type Harness } from './service-harness';

let harness: Harness;
let projectId: string;

beforeEach(async () => {
  harness = await createHarness();
  const project = await createProject(harness.context, projectInput({ slug: 'docs-project' }));
  projectId = project.id;
});

afterEach(() => {
  harness.close();
});

describe('PRJ-7: document CRUD', () => {
  it('creates a doc and derives its token estimate from the body', async () => {
    const body = 'word '.repeat(400).trim();
    const doc = await createDoc(harness.context, projectId, {
      slug: 'quickstart',
      title: 'Quickstart',
      bodyMarkdown: body,
      section: 'guide',
      isPublished: true,
    });
    expect(doc.tokenEstimate).toBe(estimateTokens(body));
    expect(doc.tokenEstimate).toBeGreaterThan(0);
  });

  it('rejects a duplicate slug inside the same project but allows it elsewhere', async () => {
    await createDoc(harness.context, projectId, { slug: 'shared-slug', title: 'First' });
    await expect(createDoc(harness.context, projectId, { slug: 'shared-slug', title: 'Second' })).rejects.toSatisfy(
      (error: unknown) => isServiceError(error) && error.code === 'conflict',
    );
    const other = await createProject(harness.context, projectInput({ slug: 'other-docs' }));
    const elsewhere = await createDoc(harness.context, other.id, { slug: 'shared-slug', title: 'Third' });
    expect(elsewhere.slug).toBe('shared-slug');
  });

  it('rejects a doc for an unknown project', async () => {
    await expect(createDoc(harness.context, 'prj_missing', { slug: 'x-doc', title: 'X' })).rejects.toSatisfy(
      (error: unknown) => isServiceError(error) && error.code === 'not_found',
    );
  });

  it('updates a doc and recomputes the token estimate', async () => {
    const doc = await createDoc(harness.context, projectId, { slug: 'grow', title: 'Grow', bodyMarkdown: 'short' });
    const grown = await updateDoc(harness.context, doc.id, { bodyMarkdown: 'lorem '.repeat(800) });
    expect(grown.tokenEstimate).toBeGreaterThan(doc.tokenEstimate);
    const shrunk = await updateDoc(harness.context, doc.id, { bodyMarkdown: 'tiny' });
    expect(shrunk.tokenEstimate).toBeLessThan(grown.tokenEstimate);
  });

  it('rejects an update that collides with a sibling slug', async () => {
    await createDoc(harness.context, projectId, { slug: 'first-doc', title: 'First' });
    const second = await createDoc(harness.context, projectId, { slug: 'second-doc', title: 'Second' });
    await expect(updateDoc(harness.context, second.id, { slug: 'first-doc' })).rejects.toSatisfy(
      (error: unknown) => isServiceError(error) && error.code === 'conflict',
    );
    const renamed = await updateDoc(harness.context, second.id, { slug: 'third-doc' });
    expect(renamed.slug).toBe('third-doc');
  });

  it('rejects an empty update payload', async () => {
    const doc = await createDoc(harness.context, projectId, { slug: 'empty-patch', title: 'Empty' });
    await expect(updateDoc(harness.context, doc.id, {})).rejects.toSatisfy(
      (error: unknown) => isServiceError(error) && error.code === 'validation',
    );
  });

  it('deletes a doc and audits it', async () => {
    const doc = await createDoc(harness.context, projectId, { slug: 'doomed', title: 'Doomed' });
    await deleteDoc(harness.context, doc.id);
    expect(await getDocById(harness.db, doc.id)).toBeNull();
    const rows = await harness.db.select().from(auditLogs).where(and(eq(auditLogs.action, 'doc.delete'), eq(auditLogs.entityId, doc.id)));
    expect(rows).toHaveLength(1);
    ownExpectations(rows[0]?.beforeJson);
  });

  it('refuses to delete an unknown doc', async () => {
    await expect(deleteDoc(harness.context, 'doc_missing')).rejects.toSatisfy(
      (error: unknown) => isServiceError(error) && error.code === 'not_found',
    );
  });
});

function ownExpectations(beforeJson: string | undefined): void {
  expect(JSON.parse(beforeJson ?? '{}').slug).toBe('doomed');
}

describe('PRJ-7: publishing and ordering', () => {
  it('toggles publish state and counts published docs for health', async () => {
    const doc = await createDoc(harness.context, projectId, { slug: 'toggle', title: 'Toggle', isPublished: false });
    expect(await countPublishedDocs(harness.db, projectId)).toBe(0);
    await setDocPublished(harness.context, doc.id, true);
    expect(await countPublishedDocs(harness.db, projectId)).toBe(1);
    await setDocPublished(harness.context, doc.id, false);
    expect(await countPublishedDocs(harness.db, projectId)).toBe(0);
  });

  it('lists only published docs when asked', async () => {
    await createDoc(harness.context, projectId, { slug: 'pub-doc', title: 'Published', isPublished: true });
    await createDoc(harness.context, projectId, { slug: 'draft-doc', title: 'Draft', isPublished: false });
    const published = await listDocs(harness.db, projectId, { publishedOnly: true });
    expect(published.map((row) => row.slug)).toEqual(['pub-doc']);
    expect(await listDocs(harness.db, projectId)).toHaveLength(2);
  });

  it('reorders docs and returns the doc tree in sort order', async () => {
    const a = await createDoc(harness.context, projectId, { slug: 'aaa-doc', title: 'A', sortOrder: 5 });
    const b = await createDoc(harness.context, projectId, { slug: 'bbb-doc', title: 'B', sortOrder: 1 });
    await reorderDocs(harness.context, projectId, {
      entries: [ { id: a.id, sortOrder: 0 }, { id: b.id, sortOrder: 2 } ],
    });
    const tree = await getDocTree(harness.db, projectId);
    expect(tree.map((node) => node.slug)).toEqual(['aaa-doc', 'bbb-doc']);
    expect(tree.every((node) => Array.isArray(node.children))).toBe(true);
  });

  it('aggregates totals, published counts and token sums', async () => {
    await createDoc(harness.context, projectId, { slug: 'stat-a', title: 'A', bodyMarkdown: 'x '.repeat(100), isPublished: true });
    await createDoc(harness.context, projectId, { slug: 'stat-b', title: 'B', bodyMarkdown: 'y '.repeat(50), isPublished: false });
    const stats = await docStats(harness.db, projectId);
    expect(stats.total).toBe(2);
    expect(stats.published).toBe(1);
    expect(stats.tokens).toBeGreaterThan(0);
  });

  it('reads a single doc by slug and by id', async () => {
    const doc = await createDoc(harness.context, projectId, { slug: 'lookup', title: 'Lookup' });
    expect((await getDocBySlug(harness.db, projectId, 'lookup'))?.id).toBe(doc.id);
    expect((await getDocById(harness.db, doc.id))?.slug).toBe('lookup');
    expect(await getDocBySlug(harness.db, projectId, 'absent')).toBeNull();
  });

  it('invalidates the docs tag on every write', async () => {
    const doc = await createDoc(harness.context, projectId, { slug: 'tagged', title: 'Tagged' });
    await updateDoc(harness.context, doc.id, { title: 'Tagged 2' });
    await setDocPublished(harness.context, doc.id, true);
    expect(harness.invalidated.filter((tag) => tag === 'docs:project:' + projectId).length).toBeGreaterThanOrEqual(3);
  });

  it('keeps the body and token estimate consistent across a rename', async () => {
    const doc = await createDoc(harness.context, projectId, { slug: 'renamed', title: 'Renamed', bodyMarkdown: 'alpha beta gamma' });
    const updated = await updateDoc(harness.context, doc.id, { title: 'Renamed 2' });
    expect(updated.bodyMarkdown).toBe('alpha beta gamma');
    expect(updated.tokenEstimate).toBe(doc.tokenEstimate);
    const rows = await harness.db.select().from(projectDocs).where(eq(projectDocs.id, doc.id));
    expect(rows[0]?.tokenEstimate).toBe(doc.tokenEstimate);
  });
});
