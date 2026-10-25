import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { ensureDatabaseReady } from "@/lib/db/migrate";
import * as schema from "@/lib/db/schema";
import { requireAuth } from "@/lib/auth/current";
import { getProjectById } from "@/lib/services/projects";
import { listRoadmapItems } from "@/lib/services/roadmap";
import { SectionHeading } from "@/components/ui";
import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import { Checkbox, Field, Select, TextArea } from "@/components/admin/fields";
import { ActionForm } from "@/components/admin/action-form";
import {
  createRoadmapItemAction,
  deleteRoadmapItemAction,
  milestoneToReleaseAction,
  moveRoadmapItemAction,
  toggleRoadmapVisibilityAction,
  updateRoadmapItemAction,
} from "@/app/(admin)/_actions/p8-actions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Roadmap" };

const STATUS_LABELS: Record<string, string> = {
  planned: "Planned",
  in_progress: "In progress",
  shipped: "Shipped",
  paused: "Paused",
  cancelled: "Cancelled",
};

const PRIORITY_LABELS: Record<number, string> = {
  1: "P1 - critical",
  2: "P2 - high",
  3: "P3 - normal",
  4: "P4 - low",
  5: "P5 - someday",
};

/** Every quarter from the project's items, newest first, so the board reads like a calendar. */
function quarterOrder(items: { quarterLabel: string }[]): string[] {
  const unique = [...new Set(items.map((item) => item.quarterLabel))];
  return unique.sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
}

export default async function AdminRoadmapPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAuth({ capability: "project.read" });
  await ensureDatabaseReady();
  const { id } = await params;
  const db = getDb().db;
  const project = await getProjectById(db, id);
  if (!project) notFound();

  const [items, releaseRows] = await Promise.all([
    listRoadmapItems(db, project.id),
    db.select().from(schema.projectReleases).where(eq(schema.projectReleases.projectId, project.id)),
  ]);

  const quarters = quarterOrder(items);
  const shipped = items.filter((item) => item.status === "shipped");
  const publicCount = items.filter((item) => item.isPublic).length;

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-widest text-muted">
            <Link href="/admin/projects" className="hover:text-ink">Projects</Link>
            {" / "}
            <Link href={"/admin/projects/" + project.id} className="hover:text-ink">{project.name}</Link>
          </p>
          <SectionHeading
            className="mt-2"
            title="Roadmap"
            description="Milestones carry a quarter tag, a priority, and a public toggle. A shipped milestone converts into a release draft in one click."
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge>{items.length} milestones</Badge>
          <Badge>{publicCount} public</Badge>
          <Badge>{shipped.length} shipped</Badge>
          <Link href={"/admin/projects/" + project.id + "/releases"} className={buttonStyles("secondary", "sm")}>
            Releases
          </Link>
        </div>
      </div>

      <section aria-labelledby="roadmap-board-heading" className="rounded border border-line bg-surface p-6">
        <h2 id="roadmap-board-heading" className="text-xs font-medium uppercase tracking-widest text-muted">
          Kanban board
        </h2>
        <p className="mt-1 text-xs text-muted">
          Each column is a status; moving a card persists immediately through the roadmap service.
        </p>
        {/* All five columns always render, empty or not: the board is the map of
            the workflow, so it must look the same before the first milestone
            exists as it does after. */}
        {items.length === 0 ? <p className="mt-4 text-xs text-muted">No milestones yet. Add the first one below.</p> : null}
        <div className="mt-6 grid gap-4 md:grid-cols-3 lg:grid-cols-5">
            {schema.ROADMAP_STATUSES.map((status) => {
              const column = items.filter((item) => item.status === status);
              return (
                <div key={status} className="rounded border border-line bg-canvas p-3" data-testid={"roadmap-column-" + status}>
                  <h3 className="flex items-center justify-between text-xs font-medium uppercase tracking-widest text-muted">
                    <span>{STATUS_LABELS[status] ?? status}</span>
                    <span className="font-mono">{column.length}</span>
                  </h3>
                  <ul className="mt-3 space-y-2">
                    {column.map((item) => {
                      const nextStatus =
                        schema.ROADMAP_STATUSES[Math.min(schema.ROADMAP_STATUSES.indexOf(status) + 1, schema.ROADMAP_STATUSES.length - 1)] ?? status;
                      return (
                        <li key={item.id} className="rounded border border-line bg-surface p-3" data-testid={"roadmap-card-" + item.id}>
                          <p className="text-sm font-medium text-ink">{item.title}</p>
                          <p className="mt-1 text-xs text-muted">{item.quarterLabel}</p>
                          <p className="mt-1 text-xs text-muted">{PRIORITY_LABELS[item.priority] ?? "P" + String(item.priority)}</p>
                          <div className="mt-2 flex flex-wrap items-center gap-1">
                            <Badge>{item.isPublic ? "public" : "internal"}</Badge>
                            {item.releaseId ? <Badge>release linked</Badge> : null}
                          </div>
                          <div className="mt-3 flex flex-wrap gap-2">
                            {status !== "shipped" ? (
                              <ActionForm
                                action={moveRoadmapItemAction}
                                submitLabel={"Move to " + (STATUS_LABELS[nextStatus] ?? nextStatus)}
                                variant="ghost"
                              >
                                <input type="hidden" name="itemId" value={item.id} />
                                <input type="hidden" name="projectId" value={project.id} />
                                <input type="hidden" name="status" value={nextStatus} />
                              </ActionForm>
                            ) : null}
                            <ActionForm
                              action={toggleRoadmapVisibilityAction}
                              submitLabel={item.isPublic ? "Make internal" : "Make public"}
                              variant="ghost"
                            >
                              <input type="hidden" name="itemId" value={item.id} />
                              <input type="hidden" name="projectId" value={project.id} />
                              <input type="hidden" name="isPublic" value={item.isPublic ? "false" : "true"} />
                            </ActionForm>
                          </div>
                        </li>
                      );
                    })}
                    {column.length === 0 ? <li className="text-xs text-muted">Nothing here.</li> : null}
                  </ul>
                </div>
              );
            })}
        </div>
      </section>

      <section aria-labelledby="roadmap-list-heading" className="rounded border border-line bg-surface p-6">
        <h2 id="roadmap-list-heading" className="text-xs font-medium uppercase tracking-widest text-muted">
          List by quarter
        </h2>
        {quarters.length === 0 ? (
          <p className="mt-3 text-sm text-muted">No quarters to show yet.</p>
        ) : (
          <div className="mt-4 space-y-8">
            {quarters.map((quarter) => (
              <div key={quarter}>
                <h3 className="font-mono text-sm font-semibold text-ink">{quarter}</h3>
                <ul className="mt-3 divide-y divide-line border-y border-line">
                  {items
                    .filter((item) => item.quarterLabel === quarter)
                    .map((item) => (
                      <li key={item.id} className="py-4" data-testid={"roadmap-row-" + item.id}>
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-ink">{item.title}</p>
                            {item.description ? <p className="mt-1 text-sm text-muted">{item.description}</p> : null}
                            <p className="mt-1 text-xs text-muted">
                              {STATUS_LABELS[item.status] ?? item.status} · {PRIORITY_LABELS[item.priority] ?? "P" + String(item.priority)} ·{" "}
                              {item.isPublic ? "public" : "internal"}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {item.status === "shipped" && !item.releaseId ? (
                              <ActionForm
                                action={milestoneToReleaseAction}
                                submitLabel="Draft release"
                                variant="secondary"
                                className="flex items-end gap-2"
                              >
                                <input type="hidden" name="itemId" value={item.id} />
                                <input type="hidden" name="projectId" value={project.id} />
                                <label className="text-xs text-muted">
                                  <span className="sr-only">Version for {item.title}</span>
                                  <input
                                    name="version"
                                    required
                                    placeholder="1.0.0"
                                    className="w-24 rounded border border-line bg-canvas px-2 py-1 font-mono text-xs text-ink"
                                  />
                                </label>
                              </ActionForm>
                            ) : null}
                            {item.releaseId ? <Badge>has release</Badge> : null}
                            <ActionForm
                              action={deleteRoadmapItemAction}
                              submitLabel="Delete"
                              variant="ghost"
                              confirm={"Delete the milestone \"" + item.title + "\"?"}
                            >
                              <input type="hidden" name="itemId" value={item.id} />
                              <input type="hidden" name="projectId" value={project.id} />
                            </ActionForm>
                          </div>
                        </div>
                        <details className="mt-3">
                          <summary className="cursor-pointer text-xs text-muted">Edit milestone</summary>
                          <ActionForm
                            action={updateRoadmapItemAction}
                            submitLabel="Save milestone"
                            variant="secondary"
                            className="mt-3 grid gap-3 md:grid-cols-2"
                          >
                            <input type="hidden" name="itemId" value={item.id} />
                            <input type="hidden" name="projectId" value={project.id} />
                            <Field label="Title" name={"title-" + item.id} defaultValue={item.title} required />
                            <Select
                              label="Quarter"
                              name="quarterLabel"
                              defaultValue={item.quarterLabel}
                              options={quarters}
                            />
                            <Select
                              label="Priority"
                              name="priority"
                              defaultValue={String(item.priority)}
                              options={["1", "2", "3", "4", "5"]}
                            />
                            <Select
                              label="Status"
                              name="status"
                              defaultValue={item.status}
                              options={[...schema.ROADMAP_STATUSES]}
                            />
                            <div className="md:col-span-2">
                              <TextArea label="Description" name="description" defaultValue={item.description} rows={3} />
                            </div>
                            <Checkbox label="Visible on the public roadmap" name="isPublic" defaultChecked={item.isPublic} />
                          </ActionForm>
                        </details>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="roadmap-new-heading" className="rounded border border-line bg-surface p-6">
        <h2 id="roadmap-new-heading" className="text-xs font-medium uppercase tracking-widest text-muted">
          Add a milestone
        </h2>
        <ActionForm action={createRoadmapItemAction} submitLabel="Add milestone" className="mt-4 grid gap-3 md:grid-cols-2">
          <input type="hidden" name="projectId" value={project.id} />
          <Field label="Title" name="title" required placeholder="Branchable snapshots" />
          <Select
            label="Quarter"
            name="quarterLabel"
            defaultValue={quarters[0] ?? "2026-Q1"}
            options={quarters.length > 0 ? quarters : ["2026-Q1", "2026-Q2", "2026-Q3", "2026-Q4"]}
          />
          <Select
            label="Priority"
            name="priority"
            defaultValue="3"
            options={["1", "2", "3", "4", "5"]}
          />
          <Select
            label="Status"
            name="status"
            defaultValue="planned"
            options={[...schema.ROADMAP_STATUSES]}
          />
          <div className="md:col-span-2">
            <TextArea label="Description" name="description" rows={3} />
          </div>
          <Checkbox label="Visible on the public roadmap" name="isPublic" defaultChecked />
        </ActionForm>
      </section>

      <p className="text-xs text-muted">
        {releaseRows.length} release(s) already recorded for this project. Converted milestones link to the
        release draft they produced.
      </p>
    </div>
  );
}