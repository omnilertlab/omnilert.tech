import type { Metadata } from "next";
import { desc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { ensureDatabaseReady } from "@/lib/db/migrate";
import * as schema from "@/lib/db/schema";
import { requireAuth } from "@/lib/auth/current";
import { SectionHeading } from "@/components/ui";
import { Metric, MetricGrid } from "@/components/ui/metric";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Analytics" };

export default async function AnalyticsPage() {
  await requireAuth({ capability: "audit.read" });
  await ensureDatabaseReady();
  const db = getDb().db;
  const [rollups, waitlist, projects] = await Promise.all([
    db.select().from(schema.analyticsRollups).orderBy(desc(schema.analyticsRollups.day)).limit(30),
    db.select().from(schema.waitlistEntries).limit(500),
    db.select().from(schema.projects).limit(200),
  ]);
  const views = rollups.reduce((total, rollup) => total + rollup.pageviews, 0);
  const confirmed = waitlist.filter((entry) => entry.confirmedAt !== null).length;

  return (
    <div className="max-w-5xl">
      <SectionHeading level={1} eyebrow="Telemetry" title="Analytics" description="Privacy-first rollups. No cookies, no cross-site identifiers, no raw IPs — only hashed, salted request keys." />
      <MetricGrid className="mt-8">
        <Metric label="Page views" value={String(views)} hint="all rollups" />
        <Metric label="Waitlist" value={String(waitlist.length)} hint={confirmed + " confirmed"} />
        <Metric label="Projects" value={String(projects.length)} />
        <Metric label="Rollup buckets" value={String(rollups.length)} />
      </MetricGrid>

      <h2 className="mt-12 text-lg font-semibold text-ink">Recent buckets</h2>
      <div className="mt-4 overflow-x-auto rounded border border-line">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">Analytics rollups</caption>
          <thead className="bg-surface text-left">
            <tr>
              {["Period", "Path", "Views", "Sessions"].map((label) => (
                <th key={label} scope="col" className="border-b border-line px-4 py-3 font-medium text-ink">{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rollups.map((rollup) => (
              <tr key={rollup.id}>
                <td className="border-b border-line px-4 py-2 text-muted">{rollup.day}</td>
                <td className="border-b border-line px-4 py-2 text-ink">{rollup.path}</td>
                <td className="border-b border-line px-4 py-2 text-muted">{rollup.pageviews}</td>
                <td className="border-b border-line px-4 py-2 text-muted">{rollup.uniqueVisitors}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-xs text-muted">Rollups are append-only and aggregated at write time; individual visits are never stored.</p>
    </div>
  );
}
