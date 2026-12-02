import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/lib/db";
import { ensureDatabaseReady } from "@/lib/db/migrate";
import * as schema from "@/lib/db/schema";
import { SectionHeading } from "@/components/ui";
import { buttonStyles } from "@/components/ui/button";
import { BulkProjectBar } from "@/components/admin/bulk-project-bar";
import { ProjectsWorkspace } from "@/components/admin/projects-workspace";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Projects" };

export default async function AdminProjectsPage() {
  await ensureDatabaseReady();
  const rows = await getDb().db.select().from(schema.projects).orderBy(schema.projects.sortOrder);

  const projectsData = rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    name: r.name,
    tagline: r.tagline,
    status: r.status,
    visibility: r.visibility,
    featured: r.featured,
    updatedAt: r.updatedAt,
  }));

  return (
    <div className="max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionHeading
          level={1}
          eyebrow="Projects"
          title="Portfolio"
          description="Every project record, including drafts, private rows and archived entries. Select rows to act on them in bulk."
        />
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/projects/import" className={buttonStyles("secondary", "sm")}>Import from GitHub</Link>
          <Link href="/admin/projects/new" className={buttonStyles("primary", "sm")}>New project</Link>
        </div>
      </div>

      <ProjectsWorkspace projects={projectsData} />

      <section aria-labelledby="bulk-heading" className="mt-12">
        <h2 id="bulk-heading" className="text-xs font-medium uppercase tracking-widest text-muted">
          Batch operations
        </h2>
        <p className="mt-2 text-sm text-muted">
          Range-select with Shift+Click or select everything with Ctrl/Cmd+A, then change status,
          visibility or featured state, export the selection, or archive it.
        </p>
        <BulkProjectBar
          projects={rows.map((row) => ({
            id: row.id,
            name: row.name,
            slug: row.slug,
            status: row.status,
            visibility: row.visibility,
            featured: row.featured,
          }))}
        />
      </section>
    </div>
  );
}
