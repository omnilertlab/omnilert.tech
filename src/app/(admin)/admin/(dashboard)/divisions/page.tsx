import type { Metadata } from "next";
import Link from "next/link";
import { asc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { ensureDatabaseReady } from "@/lib/db/migrate";
import * as schema from "@/lib/db/schema";
import { requireAuth } from "@/lib/auth/current";
import { SectionHeading } from "@/components/ui";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Divisions" };

export default async function DivisionsPage() {
  await requireAuth({ capability: "project.read" });
  await ensureDatabaseReady();
  const db = getDb().db;
  const [divisions, projects] = await Promise.all([
    db.select().from(schema.divisions).orderBy(asc(schema.divisions.sortOrder)),
    db.select({ id: schema.projects.id, divisionId: schema.projects.divisionId, visibility: schema.projects.visibility }).from(schema.projects),
  ]);

  return (
    <div className="max-w-4xl">
      <SectionHeading level={1} eyebrow="Structure" title="Divisions" description="Umbrella labels that group projects on the public hub." />
      <ul className="mt-8 divide-y divide-line border-y border-line">
        {divisions.map((division) => {
          const members = projects.filter((project) => project.divisionId === division.id);
          return (
            <li key={division.id} className="py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Link href={"/division/" + division.slug} className="text-ink hover:underline">{division.name}</Link>
                <span className="text-xs text-muted">{members.length} project{members.length === 1 ? "" : "s"}</span>
              </div>
              <p className="mt-1 text-sm text-muted">{division.tagline}</p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
