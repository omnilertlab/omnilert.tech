import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/lib/db";
import { ensureDatabaseReady } from "@/lib/db/migrate";
import { getCurrentSession } from "@/lib/auth/current";
import { listProposals } from "@/lib/services/proposals";
import { SectionHeading } from "@/components/ui";
import { Metric, MetricGrid } from "@/components/ui/metric";
import { buttonStyles } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Overview" };

export default async function AdminOverviewPage() {
  await ensureDatabaseReady();
  const [session, proposals, projects] = await Promise.all([
    getCurrentSession(),
    listProposals(getDb().db, { status: "pending", limit: 20 }),
    getDb().db.select().from((await import("@/lib/db/schema")).projects).limit(200),
  ]);
  const published = projects.filter((project) => project.publishedAt !== null && project.deletedAt === null).length;
  const drafts = projects.filter((project) => project.publishedAt === null && project.deletedAt === null).length;

  return (
    <div className="max-w-5xl">
      <SectionHeading level={1} eyebrow="Overview" title={"Signed in as " + (session?.displayName ?? "operator")} description="Portfolio state, pending reviews and recent operator activity." />
      <MetricGrid className="mt-8">
        <Metric label="Projects" value={String(projects.length)} hint={published + " published"} />
        <Metric label="Drafts" value={String(drafts)} />
        <Metric label="Pending proposals" value={String(proposals.length)} />
        <Metric label="Role" value={session?.role ?? "none"} />
      </MetricGrid>

      <section aria-labelledby="queue" className="mt-12">
        <div className="flex items-end justify-between gap-4">
          <h2 id="queue" className="text-lg font-semibold text-ink">Review queue</h2>
          <Link href="/admin/proposals" className={buttonStyles("ghost", "sm")}>All proposals</Link>
        </div>
        {proposals.length === 0 ? (
          <p className="mt-4 text-sm text-muted">Nothing waiting for review.</p>
        ) : (
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {proposals.slice(0, 5).map((proposal) => (
              <li key={proposal.id} className="flex items-center justify-between gap-4 py-3">
                <div>
                  <p className="text-sm text-ink">{proposal.entityType} · {proposal.action}</p>
                  <p className="mt-0.5 text-xs text-muted">{proposal.actorLabel} · {proposal.origin}</p>
                </div>
                <span className="font-mono text-xs text-muted">{proposal.id.slice(0, 8)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
