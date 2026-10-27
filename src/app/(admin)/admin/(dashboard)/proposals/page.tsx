import type { Metadata } from "next";
import { getDb } from "@/lib/db";
import { ensureDatabaseReady } from "@/lib/db/migrate";
import { listProposals, parseProposalJson } from "@/lib/services/proposals";
import { requireAuth } from "@/lib/auth/current";
import { SectionHeading } from "@/components/ui";
import { Badge } from "@/components/ui/badge";
import { ActionForm } from "@/components/admin/action-form";
import { reviewProposalAction } from "@/app/(admin)/_actions/admin-actions";
import { DiffDrawer } from "@/components/admin/diff-drawer";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Proposals" };

export default async function ProposalsPage() {
  await requireAuth({ capability: "proposal.review" });
  await ensureDatabaseReady();
  const pending = await listProposals(getDb().db, { status: "pending", limit: 100 });
  const reviewed = await listProposals(getDb().db, { limit: 100 });
  const history = reviewed.filter((row) => row.status !== "pending").slice(0, 20);

  return (
    <div className="max-w-5xl">
      <SectionHeading level={1} eyebrow="Human in the loop" title="Proposals" description="Contributor and agent writes wait here until a reviewer applies or rejects them." />

      <section aria-labelledby="proposals-pending-heading">
      <h2 id="proposals-pending-heading" className="mt-10 text-lg font-semibold text-ink">Pending ({pending.length})</h2>
      {pending.length === 0 ? (
        <p className="mt-3 text-sm text-muted">Nothing waiting for review.</p>
      ) : (
        <ul className="mt-4 space-y-4">
          {pending.map((proposal) => {
            const parsed = parseProposalJson(proposal);
            return (
              <li key={proposal.id} className="rounded border border-line bg-surface p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm text-ink">
                    <span className="font-medium">{proposal.entityType}</span> · {proposal.action}
                  </p>
                  <Badge tone="accent">{proposal.origin}</Badge>
                </div>
                <p className="mt-1 text-xs text-muted">Proposed by {proposal.actorLabel}</p>
                <pre className="mt-3 max-h-48 overflow-auto rounded bg-canvas p-3 font-mono text-2xs text-muted">
                  {JSON.stringify(parsed.proposed, null, 2)}
                </pre>
                <div className="mt-3 flex flex-wrap gap-3">
                  <DiffDrawer
                    triggerLabel="Inspect suggestion diff"
                    title={"AI Suggestion: " + proposal.entityType + " · " + proposal.action}
                    description={"Mandatory human review before applying machine suggestions ([AI-7]). Proposed by " + proposal.actorLabel + "."}
                    testId="ai-diff-drawer"
                    fields={Object.entries(parsed.proposed && typeof parsed.proposed === "object" ? (parsed.proposed as Record<string, unknown>) : {}).map(([key, val]) => ({
                      name: key,
                      before: String((parsed.before && typeof parsed.before === "object" ? (parsed.before as Record<string, unknown>)[key] : "") ?? ""),
                      after: typeof val === "string" ? val : JSON.stringify(val),
                    }))}
                  />
                  <ActionForm action={reviewProposalAction} submitLabel="Approve and apply">
                    <input type="hidden" name="id" value={proposal.id} />
                    <input type="hidden" name="decision" value="approve" />
                  </ActionForm>
                  <ActionForm action={reviewProposalAction} submitLabel="Reject" variant="secondary" confirm="Reject this proposal?">
                    <input type="hidden" name="id" value={proposal.id} />
                    <input type="hidden" name="decision" value="reject" />
                  </ActionForm>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      </section>

      <h2 className="mt-12 text-lg font-semibold text-ink">Recent decisions</h2>
      {history.length === 0 ? (
        <p className="mt-3 text-sm text-muted">No decisions yet.</p>
      ) : (
        <ul className="mt-4 divide-y divide-line border-y border-line">
          {history.map((row) => (
            <li key={row.id} className="flex items-center justify-between gap-4 py-3 text-sm">
              <span className="text-ink">{row.entityType} · {row.action}</span>
              <span className="text-muted">{row.status}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
