import type { Metadata } from "next";
import { desc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { ensureDatabaseReady } from "@/lib/db/migrate";
import * as schema from "@/lib/db/schema";
import { requireAuth } from "@/lib/auth/current";
import { SectionHeading } from "@/components/ui";
import { Badge } from "@/components/ui/badge";
import { formatRelativeTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Activity" };

export default async function ActivityPage() {
  await requireAuth({ capability: "audit.read" });
  await ensureDatabaseReady();
  const rows = await getDb().db.select().from(schema.auditLogs).orderBy(desc(schema.auditLogs.createdAt)).limit(100);

  return (
    <div className="max-w-5xl">
      <SectionHeading level={1} eyebrow="Audit" title="Activity" description="Append-only log of every mutation, actor and timestamp." />
      <div className="mt-8 overflow-x-auto rounded border border-line">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">Audit log entries</caption>
          <thead className="bg-surface text-left">
            <tr>
              {["When", "Actor", "Action", "Entity", "Summary"].map((label) => (
                <th key={label} scope="col" className="border-b border-line px-4 py-3 font-medium text-ink">{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="border-b border-line px-4 py-2 text-muted">{formatRelativeTime(new Date(row.createdAt))}</td>
                <td className="border-b border-line px-4 py-2 text-ink">{row.actorLabel ?? row.actorType}</td>
                <td className="border-b border-line px-4 py-2"><Badge tone="neutral">{row.action}</Badge></td>
                <td className="border-b border-line px-4 py-2 text-muted">{row.entityType}</td>
                <td className="border-b border-line px-4 py-2 text-muted">{row.entityId || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-xs text-muted">{rows.length} most recent entries. Entries are never edited or deleted.</p>
    </div>
  );
}
