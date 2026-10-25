import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/lib/db";
import { ensureDatabaseReady } from "@/lib/db/migrate";
import * as schema from "@/lib/db/schema";
import { SectionHeading } from "@/components/ui";
import { buttonStyles } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { BulkProjectBar } from "@/components/admin/bulk-project-bar";
import { formatRelativeTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Projects" };

export default async function AdminProjectsPage() {
  await ensureDatabaseReady();
  const rows = await getDb().db.select().from(schema.projects).orderBy(schema.projects.sortOrder);

  return (
    <div className="max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionHeading
          level={1}
          eyebrow="Projects"
          title="Portfolio"
          description="Every project record, including drafts, private rows and archived entries. Select rows to act on them in bulk."
        />
        <Link href="/admin/projects/new" className={buttonStyles("primary", "sm")}>New project</Link>
      </div>

      <div className="mt-8 overflow-x-auto rounded border border-line">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">Project records</caption>
          <thead className="bg-surface text-left">
            <tr>
              {["Name", "Status", "Visibility", "Featured", "Updated", ""].map((label) => (
                <th key={label} scope="col" className="border-b border-line px-4 py-3 font-medium text-ink">{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="hover:bg-surface">
                <th scope="row" className="border-b border-line px-4 py-3 text-left font-normal">
                  <Link href={"/admin/projects/" + row.id} className="text-ink hover:underline">{row.name}</Link>
                  <p className="mt-0.5 font-mono text-2xs text-muted">{row.slug}</p>
                </th>
                <td className="border-b border-line px-4 py-3"><StatusBadge status={row.status} /></td>
                <td className="border-b border-line px-4 py-3 text-muted">{row.visibility}</td>
                <td className="border-b border-line px-4 py-3 text-muted">{row.featured ? "Yes" : "—"}</td>
                <td className="border-b border-line px-4 py-3 text-muted">{formatRelativeTime(new Date(row.updatedAt))}</td>
                <td className="border-b border-line px-4 py-3 text-right">
                  <Link href={"/projects/" + row.slug} className="text-xs text-muted hover:text-ink">View</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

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

      <p className="mt-6 text-xs text-muted">{rows.length} record{rows.length === 1 ? "" : "s"}.</p>
    </div>
  );
}
