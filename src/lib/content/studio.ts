import "server-only";

import { cache } from "react";
import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { ensureDatabaseReady } from "@/lib/db/migrate";
import { parseJsonColumn } from "./json";
import { featureFlagsSchema, seoDefaultsSchema, socialLinksSchema } from "./schemas";

export interface StudioProfile {
  id: string;
  studioName: string;
  studioShortName: string;
  legalEntityName: string | null;
  tagline: string;
  heroHeadline: string;
  heroSubheadline: string;
  primaryDomain: string;
  supportEmail: string;
  accentHex: string;
  locale: string;
  socialLinks: Record<string, string>;
  featureFlags: Record<string, boolean>;
  seoDefaults: Record<string, unknown>;
}

export interface Division {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  tagline: string;
  description: string;
  accentHex: string;
  icon: string | null;
  isPublic: boolean;
}

export const getStudioProfile = cache(async (): Promise<StudioProfile> => {
  await ensureDatabaseReady();
  const { db } = getDb();
  const rows = await db.select().from(schema.siteSettings).limit(1);
  const row = rows[0];
  if (!row) throw new Error("Studio profile is missing: database seed did not run (DB-2).");
  return {
    id: row.id,
    studioName: row.studioName,
    studioShortName: row.studioShortName,
    legalEntityName: row.legalEntityName,
    tagline: row.tagline,
    heroHeadline: row.heroHeadline,
    heroSubheadline: row.heroSubheadline,
    primaryDomain: row.primaryDomain,
    supportEmail: row.supportEmail,
    accentHex: row.accentHex,
    locale: row.locale,
    socialLinks: parseJsonColumn(socialLinksSchema, row.socialLinksJson, {}),
    featureFlags: parseJsonColumn(featureFlagsSchema, row.featureFlagsJson, {}),
    seoDefaults: parseJsonColumn(seoDefaultsSchema, row.seoDefaultsJson, {}),
  };
});

export const getPublicDivisions = cache(async (): Promise<Division[]> => {
  await ensureDatabaseReady();
  const { db } = getDb();
  const rows = await db
    .select()
    .from(schema.divisions)
    .where(eq(schema.divisions.isPublic, true))
    .orderBy(asc(schema.divisions.sortOrder));
  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    name: row.name,
    shortName: row.shortName,
    tagline: row.tagline,
    description: row.description,
    accentHex: row.accentHex,
    icon: row.icon,
    isPublic: row.isPublic,
  }));
});
