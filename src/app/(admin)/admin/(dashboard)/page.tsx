import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/lib/db";
import { ensureDatabaseReady } from "@/lib/db/migrate";
import { getCurrentSession } from "@/lib/auth/current";
import { listProposals } from "@/lib/services/proposals";
import { and, gte, eq } from "drizzle-orm";
import { aiRuns } from "@/lib/db/schema";
import { dailyBudgetUsd, dailySpendUsd } from "@/lib/ai/cost";
import { SectionHeading } from "@/components/ui";
import { Metric, MetricGrid } from "@/components/ui/metric";
import { buttonStyles } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Overview" };

export default async function AdminOverviewPage() {
  await ensureDatabaseReady();
  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const db = getDb().db;
  const [session, proposals, projects, budgetUsd, spentUsd, todayRuns, errorRuns, tokenRows] = await Promise.all([
    getCurrentSession(),
    listProposals(db, { status: "pending", limit: 20 }),
    db.select().from((await import("@/lib/db/schema")).projects).limit(200),
    dailyBudgetUsd(db, 0),
    dailySpendUsd(db, new Date()),
    db.select({ costUsd: aiRuns.costUsd, status: aiRuns.status }).from(aiRuns).where(gte(aiRuns.createdAt, dayStart.getTime())),
    db.select({ id: aiRuns.id }).from(aiRuns).where(and(eq(aiRuns.status, "failed"), gte(aiRuns.createdAt, dayStart.getTime()))),
    db.select({ id: (await import("@/lib/db/schema")).apiTokens.id, revokedAt: (await import("@/lib/db/schema")).apiTokens.revokedAt, lastUsedAt: (await import("@/lib/db/schema")).apiTokens.lastUsedAt }).from((await import("@/lib/db/schema")).apiTokens),
  ]);

  // [ADM-12] Action-required alerts are computed from rows, never hard-coded: an
  // operator should be able to trust that an empty list means nothing is wrong.
  const remaining = Math.max(0, budgetUsd - spentUsd);
  const unpublishedDrafts = projects.filter((project) => project.publishedAt === null && project.deletedAt === null).length;
  const failedAiRuns = errorRuns.length;
  const staleTokens = tokenRows.filter((token) => token.revokedAt === null && token.lastUsedAt === null).length;
  const alerts = [
    proposals.length > 0
      ? { tone: "warning" as const, text: proposals.length + " proposal(s) waiting for human review", href: "/admin/proposals" }
      : null,
    unpublishedDrafts > 0
      ? { tone: "neutral" as const, text: unpublishedDrafts + " project(s) still unpublished", href: "/admin/projects" }
      : null,
    failedAiRuns > 0
      ? { tone: "danger" as const, text: failedAiRuns + " AI run(s) failed today", href: "/admin/activity" }
      : null,
    staleTokens > 0
      ? { tone: "neutral" as const, text: staleTokens + " issued token(s) never used", href: "/admin/tokens" }
      : null,
    remaining <= 0
      ? { tone: "danger" as const, text: "Daily AI budget exhausted", href: "/admin/settings" }
      : null,
  ].filter((alert): alert is { tone: "neutral" | "warning" | "danger"; text: string; href: string } => alert !== null);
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

      <section aria-labelledby="alerts" className="mt-12">
        <h2 id="alerts" className="text-lg font-semibold text-ink">Action required</h2>
        {alerts.length === 0 ? (
          <p className="mt-4 text-sm text-muted">Nothing needs attention.</p>
        ) : (
          <ul className="mt-4 space-y-2">
            {alerts.map((alert) => (
              <li key={alert.text} className="flex items-center justify-between gap-4 rounded border border-line px-4 py-3">
                <span className="text-sm text-ink">{alert.text}</span>
                <span className="flex items-center gap-3">
                  <Badge tone={alert.tone}>{alert.tone === "neutral" ? "info" : alert.tone}</Badge>
                  <Link href={alert.href} className={buttonStyles("ghost", "sm")}>Open</Link>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="ai-budget" className="mt-12">
        <h2 id="ai-budget" className="text-lg font-semibold text-ink">AI budget today</h2>
        <MetricGrid className="mt-4">
          <Metric label="Spent" value={"$" + spentUsd.toFixed(2)} hint={"budget $" + budgetUsd.toFixed(2)} />
          <Metric label="Remaining" value={"$" + remaining.toFixed(2)} hint={remaining <= 0 ? "exhausted" : "available"} />
          <Metric label="Runs today" value={String(todayRuns.length)} hint={String(failedAiRuns) + " failed"} />
        </MetricGrid>
      </section>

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
