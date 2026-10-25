import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/lib/db";
import { ensureDatabaseReady } from "@/lib/db/migrate";
import { requireAuth } from "@/lib/auth/current";
import { getProjectById } from "@/lib/services/projects";
import { diffSnapshots, getRevision, listRevisions, snapshotOf, type ProjectSnapshot } from "@/lib/services/revisions";
import { SectionHeading } from "@/components/ui";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { ActionForm } from "@/components/admin/action-form";
import { restoreRevisionAction } from "@/app/(admin)/_actions/p8-actions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Revisions" };

const ISO = (ms: number): string => new Date(ms).toISOString().replace("T", " ").slice(0, 16) + " UTC";

/** Render any snapshot value as a stable, readable one-liner for the diff table. */
function show(value: unknown): string {
  if (value === null || value === undefined) return "(none)";
  if (typeof value === "string") return value.length === 0 ? "(empty)" : value;
  const json = JSON.stringify(value);
  return json === undefined ? "(none)" : json;
}

export default async function AdminRevisionsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ compare?: string }>;
}) {
  await requireAuth({ capability: "project.read" });
  await ensureDatabaseReady();
  const { id } = await params;
  const { compare } = await searchParams;
  const db = getDb().db;
  const project = await getProjectById(db, id);
  if (!project) notFound();

  const revisions = await listRevisions(db, project.id, { limit: 50 });
  const current = snapshotOf(project as unknown as Record<string, unknown>);

  // The diff shown is always "chosen revision" -> "the row as it is now", which is what
  // restoring would undo. Default to the newest revision.
  const selectedNumber = compare !== undefined ? Number(compare) : revisions[0]?.revisionNumber;
  const selected =
    selectedNumber !== undefined && Number.isInteger(selectedNumber) && selectedNumber > 0
      ? await getRevision(db, project.id, selectedNumber).catch(() => null)
      : null;

  const diff = selected ? diffSnapshots(selected.snapshot as ProjectSnapshot, current) : null;

  return (
    <div className="space-y-10">
      <div>
        <p className="text-xs font-medium uppercase tracking-widest text-muted">
          <Link href="/admin/projects" className="hover:text-ink">Projects</Link>
          {" / "}
          <Link href={"/admin/projects/" + project.id} className="hover:text-ink">{project.name}</Link>
        </p>
        <SectionHeading
          className="mt-2"
          title="Revisions"
          description="Every write snapshots the project row. Pick a revision to see exactly what changed against the project as it stands now, then restore it if that is what you want."
        />
      </div>

      {revisions.length === 0 ? (
        <EmptyState
          title="No revisions recorded"
          description="Revisions appear here the first time this project is edited, published, or restored."
        />
      ) : (
        <div className="grid gap-8 lg:grid-cols-12">
          <section aria-labelledby="revision-list-heading" className="rounded border border-line bg-surface p-4 lg:col-span-4">
            <h2 id="revision-list-heading" className="text-xs font-medium uppercase tracking-widest text-muted">
              History ({revisions.length})
            </h2>
            <ol className="mt-3 divide-y divide-line">
              {revisions.map((revision) => {
                const isSelected = revision.revisionNumber === selectedNumber;
                return (
                  <li key={revision.id} className="py-2">
                    <Link
                      href={"/admin/projects/" + project.id + "/revisions?compare=" + String(revision.revisionNumber)}
                      aria-current={isSelected ? "true" : undefined}
                      className={
                        "flex items-start justify-between gap-3 rounded px-2 py-1 " +
                        (isSelected ? "bg-canvas text-ink" : "text-muted hover:bg-canvas hover:text-ink")
                      }
                      data-testid={"revision-link-" + String(revision.revisionNumber)}
                    >
                      <span className="min-w-0">
                        <span className="block font-mono text-xs">r{revision.revisionNumber}</span>
                        <span className="mt-1 block truncate text-xs">{revision.changeSummary}</span>
                        <span className="mt-1 block text-xs">{revision.authorLabel} · {ISO(revision.createdAt)}</span>
                      </span>
                      <Badge>{revision.source}</Badge>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </section>

          <section aria-labelledby="revision-diff-heading" className="rounded border border-line bg-surface p-6 lg:col-span-8">
            <h2 id="revision-diff-heading" className="text-xs font-medium uppercase tracking-widest text-muted">
              {selected ? "Changes from r" + String(selected.revisionNumber) + " to now" : "Select a revision"}
            </h2>
            {selected === null ? (
              <p className="mt-3 text-sm text-muted">That revision could not be loaded.</p>
            ) : diff === null || diff.changedFields.length === 0 ? (
              <p className="mt-3 text-sm text-muted" data-testid="revision-no-changes">
                This revision is identical to the current state of the project.
              </p>
            ) : (
              <>
                <p className="mt-2 text-xs text-muted" data-testid="revision-diff-summary">
                  {diff.changedFields.length} field(s) differ: {diff.changedFields.join(", ")}
                </p>
                <table className="mt-4 w-full text-left text-xs" data-testid="revision-diff-table">
                  <caption className="sr-only">
                    Field-level differences between revision {selected.revisionNumber} and the current project row.
                  </caption>
                  <thead>
                    <tr className="border-b border-line text-muted">
                      <th scope="col" className="py-2 pr-4 font-medium">Field</th>
                      <th scope="col" className="py-2 pr-4 font-medium">At r{selected.revisionNumber}</th>
                      <th scope="col" className="py-2 font-medium">Now</th>
                    </tr>
                  </thead>
                  <tbody>
                    {diff.changedFields.map((field) => (
                      <tr key={field} className="border-b border-line align-top" data-testid={"diff-row-" + field}>
                        <th scope="row" className="py-2 pr-4 font-mono font-normal text-ink">{field}</th>
                        <td className="max-w-xs break-words py-2 pr-4 font-mono text-muted">
                          {show((selected.snapshot as ProjectSnapshot)[field])}
                        </td>
                        <td className="max-w-xs break-words py-2 font-mono text-ink">
                          {show((current as ProjectSnapshot)[field])}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="mt-6 border-t border-line pt-4">
                  <ActionForm
                    action={restoreRevisionAction}
                    submitLabel={"Restore r" + String(selected.revisionNumber)}
                    variant="secondary"
                    confirm={"Restore this project to revision " + String(selected.revisionNumber) + "? This writes a new revision recording the restore."}
                  >
                    <input type="hidden" name="projectId" value={project.id} />
                    <input type="hidden" name="revisionNumber" value={String(selected.revisionNumber)} />
                    <input type="hidden" name="revisionId" value={selected.id} />
                  </ActionForm>
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}