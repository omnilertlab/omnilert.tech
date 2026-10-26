import "server-only";

import { asc, eq } from "drizzle-orm";
import { cache } from "react";
import * as schema from "@/lib/db/schema";
import { ensureDatabaseReady } from "@/lib/db/migrate";
import { getDb } from "@/lib/db";

/**
 * Guides are documentation rows owned by the studio profile (projectId = null).
 * The public site reads them from the database, never from the seed module.
 */
export interface PublicGuide {
  id: string;
  slug: string;
  title: string;
  summary: string;
  section: string;
  bodyMarkdown: string;
  tokenEstimate: number;
  sortOrder: number;
}

export const listPublicGuides = cache(async (): Promise<PublicGuide[]> => {
  await ensureDatabaseReady();
  const { db } = getDb();
  const rows = await db
    .select()
    .from(schema.projectDocs)
    .where(eq(schema.projectDocs.isPublished, true))
    .orderBy(asc(schema.projectDocs.sortOrder), asc(schema.projectDocs.title));
  return rows
    .filter((row) => row.projectId === null)
    .map((row) => ({
      id: row.id,
      slug: row.slug,
      title: row.title,
      summary: row.summary,
      section: row.section,
      bodyMarkdown: row.bodyMarkdown,
      tokenEstimate: row.tokenEstimate,
      sortOrder: row.sortOrder,
    }));
});

export const getPublicGuide = cache(async (slug: string): Promise<PublicGuide | null> => {
  const guides = await listPublicGuides();
  return guides.find((guide) => guide.slug === slug) ?? null;
});

/** Markdown twin body for a guide ([AGT-5], [PUB-15]). */
export function guideMarkdown(guide: PublicGuide): string {
  const body = guide.bodyMarkdown.trim();
  return body.startsWith('#') ? body + '\n' : '# ' + guide.title + '\n\n> ' + guide.summary + '\n\n' + body + '\n';
}
