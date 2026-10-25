import type { Metadata } from "next";
import { desc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { ensureDatabaseReady } from "@/lib/db/migrate";
import * as schema from "@/lib/db/schema";
import { requireAuth } from "@/lib/auth/current";
import { SectionHeading } from "@/components/ui";
import { ActivityClient, type AuditRow } from "./activity-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Activity" };

/** Audit explorer ([ADM-14]): the log is append-only, this page only projects it. */
export default async function ActivityPage() {
  await requireAuth({ capability: "audit.read" });
  await ensureDatabaseReady();
  const rows = await getDb()
    .db.select()
    .from(schema.auditLogs)
    .orderBy(desc(schema.auditLogs.createdAt))
    .limit(300);

  const projected: AuditRow[] = rows.map((row) => ({
    id: row.id,
    createdAt: row.createdAt,
    actorLabel: row.actorLabel ?? row.actorType,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    beforeJson: row.beforeJson,
    afterJson: row.afterJson,
    metadataJson: row.metadataJson,
  }));

  return (
    <div className="max-w-6xl">
      <SectionHeading
        level={1}
        eyebrow="Audit"
        title="Activity"
        description="Append-only record of every mutation, its actor and its before/after snapshot. Filter, inspect the diff, or export the current view."
      />
      <ActivityClient rows={projected} />
    </div>
  );
}
