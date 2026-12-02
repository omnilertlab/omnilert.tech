import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { ensureDatabaseReady } from "@/lib/db/migrate";
import * as schema from "@/lib/db/schema";
import { requireAuth } from "@/lib/auth/current";
import { getProjectById } from "@/lib/services/projects";
import { listRevisions } from "@/lib/services/revisions";
import { SectionHeading } from "@/components/ui";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/ui/status-badge";
import { buttonStyles } from "@/components/ui/button";
import { Checkbox, Field, Select, TextArea } from "@/components/admin/fields";
import { ActionForm } from "@/components/admin/action-form";
import { setProjectStateAction, syncGithubProjectAction, updateProjectAction } from "@/app/(admin)/_actions/admin-actions";
import { DiffDrawer } from "@/components/admin/diff-drawer";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Project" };

const STATUSES = ["concept", "in_development", "alpha", "beta", "live", "maintenance", "deprecated", "archived"] as const;
const VISIBILITIES = ["public", "unlisted", "private"] as const;

export default async function AdminProjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAuth({ capability: "project.read" });
  await ensureDatabaseReady();
  const { id } = await params;
  const project = await getProjectById(getDb().db, id);
  if (!project) notFound();
  const db = getDb().db;
  const [revisions, docs, releases, roadmap, relations] = await Promise.all([
    listRevisions(db, project.id, { limit: 8 }),
    db.select().from(schema.projectDocs).where(eq(schema.projectDocs.projectId, project.id)).orderBy(schema.projectDocs.sortOrder),
    db.select().from(schema.projectReleases).where(eq(schema.projectReleases.projectId, project.id)).orderBy(desc(schema.projectReleases.releasedAt)),
    db.select().from(schema.projectRoadmapItems).where(eq(schema.projectRoadmapItems.projectId, project.id)),
    db.select().from(schema.projectRelationships).where(eq(schema.projectRelationships.sourceProjectId, project.id)),
  ]);

  return (
    <div className="max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionHeading level={1} eyebrow="Project" title={project.name} description={project.tagline} />
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={project.status} />
          <Badge tone={project.visibility === "public" ? "success" : "neutral"}>{project.visibility}</Badge>
          <Link href={"/projects/" + project.slug} className={buttonStyles("ghost", "sm")}>View public page</Link>
        </div>
      </div>

      <nav aria-label="Project sections" className="mt-6 flex flex-wrap gap-2 border-b border-line pb-3 text-sm">
        {["overview", "docs", "releases", "roadmap", "relations", "revisions"].map((section) => (
          <a key={section} href={"#" + section} className="rounded px-2 py-1 text-muted hover:bg-surface hover:text-ink">{section}</a>
        ))}
      </nav>

      <section id="overview" aria-labelledby="overview-heading" className="mt-8">
        <h2 id="overview-heading" className="text-lg font-semibold text-ink">Overview</h2>
        <ActionForm action={updateProjectAction} submitLabel="Save changes" className="mt-4 space-y-5">
          <input type="hidden" name="id" value={project.id} />
          <Field label="Name" name="name" required defaultValue={project.name} />
          <Field label="Tagline" name="tagline" required defaultValue={project.tagline} />
          <TextArea label="Summary" name="summary" rows={3} defaultValue={project.summary} />
          <TextArea label="Description (markdown)" name="descriptionMarkdown" rows={10} defaultValue={project.descriptionMarkdown} />
          <div className="grid gap-5 sm:grid-cols-2">
            <Select label="Status" name="status" options={STATUSES} defaultValue={project.status} />
            <Select label="Visibility" name="visibility" options={VISIBILITIES} defaultValue={project.visibility} />
          </div>
          <Checkbox label="Featured" name="featured" defaultChecked={project.featured} />
        </ActionForm>

        {project.githubRepo ? (
          <div className="mt-6 border-y border-line py-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-ink">GitHub source</h3>
                <p className="mt-1 text-sm text-muted">{project.githubRepo}</p>
                <p className="mt-1 text-xs text-muted">
                  {project.githubSyncedAt
                    ? "Last synced " + new Date(project.githubSyncedAt).toISOString().replace("T", " ").slice(0, 16) + " UTC"
                    : "Not synced yet"}
                </p>
              </div>
              <ActionForm action={syncGithubProjectAction} submitLabel="Sync now" variant="secondary">
                <input type="hidden" name="id" value={project.id} />
              </ActionForm>
            </div>
            <p className="mt-3 max-w-2xl text-xs text-muted">
              Sync refreshes repository metrics and writes a revision. Locked fields stay unchanged, and publishing remains a separate review step.
            </p>
          </div>
        ) : null}

        <div className="mt-6 flex flex-wrap gap-3 border-t border-line pt-6">
          <div className="flex items-center gap-3">
            <DiffDrawer
              triggerLabel="Preview draft diff"
              title="Draft vs. Live Diff"
              description="Review changes before publishing ([REV-4])."
              testId="draft-diff-drawer"
              fields={[
                { name: "name", before: project.name, after: project.name },
                { name: "status", before: project.status, after: project.status },
                { name: "visibility", before: project.visibility, after: project.visibility },
              ]}
            />
          </div>
          {(["publish", "unpublish", "archive", "unarchive", "delete", "restore"] as const).map((verb) => (
            <ActionForm
              key={verb}
              action={setProjectStateAction}
              submitLabel={verb}
              variant={verb === "delete" ? "secondary" : "ghost"}
              {...(verb === "delete" ? { confirm: "Soft-delete this project?" } : {})}
            >
              <input type="hidden" name="id" value={project.id} />
              <input type="hidden" name="verb" value={verb} />
            </ActionForm>
          ))}
        </div>
      </section>

      <section id="docs" aria-labelledby="docs-heading" className="mt-12">
        <h2 id="docs-heading" className="text-lg font-semibold text-ink">Docs ({docs.length})</h2>
        <ul className="mt-3 divide-y divide-line border-y border-line text-sm">
          {docs.map((doc) => (
            <li key={doc.id} className="flex items-center justify-between gap-4 py-2">
              <span className="text-ink">{doc.title}</span>
              <span className="font-mono text-2xs text-muted">{doc.slug}</span>
            </li>
          ))}
        </ul>
      </section>

      <section id="releases" aria-labelledby="releases-heading" className="mt-12">
        <h2 id="releases-heading" className="text-lg font-semibold text-ink">Releases ({releases.length})</h2>
        <ul className="mt-3 divide-y divide-line border-y border-line text-sm">
          {releases.map((release) => (
            <li key={release.id} className="flex items-center justify-between gap-4 py-2">
              <span className="text-ink">{release.version}</span>
              <span className="text-muted">{release.title}</span>
            </li>
          ))}
        </ul>
      </section>

      <section id="roadmap" aria-labelledby="roadmap-heading" className="mt-12">
        <h2 id="roadmap-heading" className="text-lg font-semibold text-ink">Roadmap ({roadmap.length})</h2>
        <ul className="mt-3 divide-y divide-line border-y border-line text-sm">
          {roadmap.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-4 py-2">
              <span className="text-ink">{item.title}</span>
              <span className="text-muted">{item.status}</span>
            </li>
          ))}
        </ul>
      </section>

      <section id="relations" aria-labelledby="relations-heading" className="mt-12">
        <h2 id="relations-heading" className="text-lg font-semibold text-ink">Relations ({relations.length})</h2>
        <ul className="mt-3 divide-y divide-line border-y border-line text-sm">
          {relations.map((relation) => (
            <li key={relation.id} className="flex items-center justify-between gap-4 py-2">
              <span className="text-ink">{relation.kind}</span>
              <span className="font-mono text-2xs text-muted">{relation.targetProjectId}</span>
            </li>
          ))}
        </ul>
      </section>

      <section id="revisions" aria-labelledby="revisions-heading" className="mt-12">
        <h2 id="revisions-heading" className="text-lg font-semibold text-ink">Revisions</h2>
        <ul className="mt-3 divide-y divide-line border-y border-line text-sm">
          {revisions.map((revision) => (
            <li key={revision.id} className="flex items-center justify-between gap-4 py-2">
              <span className="text-ink">{revision.changeSummary}</span>
              <span className="font-mono text-2xs text-muted">{new Date(revision.createdAt).toISOString().slice(0, 16).replace("T", " ")}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted">Rollback and diff tooling is wired in the services layer; the UI control lands with the remaining P8 work.</p>
      </section>
    </div>
  );
}
