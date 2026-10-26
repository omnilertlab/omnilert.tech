import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { ensureDatabaseReady } from "@/lib/db/migrate";
import * as schema from "@/lib/db/schema";
import { requireAuth } from "@/lib/auth/current";
import { getProjectById } from "@/lib/services/projects";
import { SectionHeading } from "@/components/ui";
import { Badge } from "@/components/ui/badge";
import { Checkbox, Field, TextArea } from "@/components/admin/fields";
import { ActionForm } from "@/components/admin/action-form";
import {
  createReleaseAction,
  deleteReleaseAction,
  updateReleaseAction,
} from "@/app/(admin)/_actions/p8-actions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Releases" };

/** The five categorised bullet lists a release carries ([PRJ-8]). */
const CATEGORIES = [
  { key: "added", label: "Added" },
  { key: "changed", label: "Changed" },
  { key: "fixed", label: "Fixed" },
  { key: "security", label: "Security" },
  { key: "breaking", label: "Breaking" },
] as const;

type ReleaseRow = typeof schema.projectReleases.$inferSelect;

/** Read one stored category list, tolerating a corrupt JSON column. */
function bulletsOf(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((entry): entry is string => typeof entry === "string") : [];
  } catch {
    return [];
  }
}

/** The five category lists, read from the columns the schema actually stores ([PRJ-8]). */
function categoriesOf(row: ReleaseRow): Record<string, string[]> {
  return {
    added: bulletsOf(row.addedJson),
    changed: bulletsOf(row.changedJson),
    fixed: bulletsOf(row.fixedJson),
    security: bulletsOf(row.securityJson),
    breaking: bulletsOf(row.breakingJson),
  };
}

export default async function AdminReleasesPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAuth({ capability: "project.read" });
  await ensureDatabaseReady();
  const { id } = await params;
  const db = getDb().db;
  const project = await getProjectById(db, id);
  if (!project) notFound();

  const releases = await db
    .select()
    .from(schema.projectReleases)
    .where(eq(schema.projectReleases.projectId, project.id))
    .orderBy(desc(schema.projectReleases.releasedAt));

  const published = releases.filter((row) => row.isPublished).length;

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
            title="Releases"
            description="One entry per version. Categories build the changelog body, so the feed and this editor can never disagree."
          />
        </div>
        <p className="text-xs font-medium uppercase tracking-widest text-muted">
          {releases.length} total, {published} published
        </p>
      </div>

      <section aria-labelledby="release-new-heading" className="rounded border border-line bg-surface p-6">
        <h2 id="release-new-heading" className="text-sm font-semibold text-ink">New release</h2>
        <ActionForm action={createReleaseAction} submitLabel="Create release">
          <input type="hidden" name="projectId" value={project.id} />
          <div className="mt-4 grid gap-5 sm:grid-cols-2">
            <Field label="Version" name="version" required placeholder="1.2.3" />
            <Field label="Title" name="title" required placeholder="Faster cold starts" />
          </div>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            {CATEGORIES.map((category) => (
              <TextArea
                key={category.key}
                label={category.label + " (one per line)"}
                name={category.key}
                rows={3}
              />
            ))}
          </div>
          <div className="mt-5">
            <TextArea label="Notes (markdown)" name="bodyMarkdown" rows={3} />
          </div>
          <div className="mt-4 flex flex-wrap gap-6">
            <Checkbox label="Publish immediately" name="isPublished" defaultChecked />
            <Checkbox label="Prerelease" name="isPrerelease" />
          </div>
        </ActionForm>
      </section>

      <section aria-labelledby="release-list-heading">
        <h2 id="release-list-heading" className="text-sm font-semibold text-ink">
          History ({releases.length})
        </h2>
        {releases.length === 0 ? (
          <p className="mt-3 text-sm text-muted">No releases yet. The first one becomes the changelog entry.</p>
        ) : (
          <ul className="mt-4 space-y-4">
            {releases.map((release) => {
              const categories = categoriesOf(release);
              return (
                <li key={release.id} className="rounded border border-line bg-surface p-4" data-testid="release-row">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm text-ink">
                      <span className="font-mono font-medium">{release.version}</span> · {release.title}
                    </p>
                    <span className="flex items-center gap-2">
                      {release.isPrerelease ? <Badge tone="accent">prerelease</Badge> : null}
                      <Badge tone={release.isPublished ? "accent" : "neutral"}>
                        {release.isPublished ? "published" : "draft"}
                      </Badge>
                    </span>
                  </div>

                  <details className="mt-3">
                    <summary className="cursor-pointer text-xs font-medium text-muted hover:text-ink">
                      Edit release
                    </summary>
                    <ActionForm action={updateReleaseAction} submitLabel="Save release">
                      <input type="hidden" name="projectId" value={project.id} />
                      <input type="hidden" name="releaseId" value={release.id} />
                      <div className="mt-4">
                        <Field label="Title" name="title" required defaultValue={release.title} idSuffix={release.id} />
                      </div>
                      <div className="mt-5 grid gap-5 sm:grid-cols-2">
                        {CATEGORIES.map((category) => (
                          <TextArea
                            key={category.key}
                            label={category.label + " (one per line)"}
                            name={category.key}
                            idSuffix={release.id}
                            rows={3}
                            defaultValue={(categories[category.key] ?? []).join(String.fromCharCode(10))}
                          />
                        ))}
                      </div>
                      <div className="mt-5">
                        <TextArea label="Notes (markdown)" name="bodyMarkdown" rows={3} defaultValue={release.bodyMarkdown} idSuffix={release.id} />
                      </div>
                      <div className="mt-4 flex flex-wrap gap-6">
                        <Checkbox label="Published" name="isPublished" defaultChecked={release.isPublished} />
                        <Checkbox label="Prerelease" name="isPrerelease" defaultChecked={release.isPrerelease} />
                      </div>
                    </ActionForm>
                    <ActionForm
                      action={deleteReleaseAction}
                      submitLabel="Delete"
                      variant="secondary"
                      confirm="Delete this release?"
                    >
                      <input type="hidden" name="projectId" value={project.id} />
                      <input type="hidden" name="releaseId" value={release.id} />
                    </ActionForm>
                  </details>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
