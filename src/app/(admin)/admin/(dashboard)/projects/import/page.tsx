import type { Metadata } from "next";
import Link from "next/link";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { ensureDatabaseReady } from "@/lib/db/migrate";
import { projects } from "@/lib/db/schema";
import { getConfig } from "@/lib/config";
import { createGithubClient, GithubError } from "@/lib/github/client";
import { getStudioProfile } from "@/lib/content/studio";
import { requireAuth } from "@/lib/auth/current";
import { SectionHeading } from "@/components/ui";
import { buttonStyles } from "@/components/ui/button";
import { Field } from "@/components/admin/fields";
import { ActionForm } from "@/components/admin/action-form";
import { importGithubProjectAction } from "@/app/(admin)/_actions/admin-actions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Import from GitHub" };

function ownerFromProfile(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname !== "github.com") return null;
    return parsed.pathname.split("/").filter(Boolean)[0] ?? null;
  } catch {
    return null;
  }
}

function formatDate(value: string | null): string {
  if (!value) return "No recent push";
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString().slice(0, 10) : "Unknown";
}

export default async function ImportGithubPage({
  searchParams,
}: {
  searchParams: Promise<{ owner?: string | string[] }>;
}) {
  await requireAuth({ capability: "project.read", mode: "page" });
  await ensureDatabaseReady();
  const db = getDb().db;
  const [profile, existingRows, params] = await Promise.all([
    getStudioProfile(),
    db.select({ id: projects.id, repo: projects.githubRepo }).from(projects).where(eq(projects.contentOrigin, "github")),
    searchParams,
  ]);
  const configuredOwner = getConfig().raw.GITHUB_OWNER ?? ownerFromProfile(profile.founderProfileUrl) ?? "";
  const owner = typeof params.owner === "string" ? params.owner.trim() : configuredOwner;
  const existing = new Map(existingRows.map((row) => [row.repo, row.id]));
  let repositories: Awaited<ReturnType<ReturnType<typeof createGithubClient>["listRepos"]>> = [];
  let error: string | null = null;

  if (owner.length > 0) {
    try {
      const discovered = await createGithubClient({ token: getConfig().raw.GITHUB_TOKEN ?? undefined }).listRepos(owner);
      repositories = discovered.filter((repository) => !existing.has(repository.fullName));
    } catch (cause) {
      error = cause instanceof GithubError || cause instanceof Error ? cause.message : "GitHub discovery failed";
    }
  }

  return (
    <div className="max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionHeading
          level={1}
          eyebrow="Projects"
          title="Import from GitHub"
          description="Discover public repositories and import their real metadata as private drafts. Nothing is published automatically."
        />
        <div className="flex gap-2">
          <Link href="/admin/projects" className={buttonStyles("ghost", "sm")}>Back to projects</Link>
          <Link href="/admin/projects/new" className={buttonStyles("secondary", "sm")}>Create manually</Link>
        </div>
      </div>

      <form method="get" className="mt-8 flex max-w-xl items-end gap-3">
        <Field
          label="GitHub user or organization"
          name="owner"
          defaultValue={owner}
          placeholder="omnilertlab"
          hint="Public repositories only, ordered by most recent push."
        />
        <button type="submit" className={buttonStyles("secondary", "sm")}>Discover</button>
      </form>

      {error ? <p role="alert" className="mt-6 text-sm text-danger">{error}</p> : null}

      {!error && owner.length > 0 ? (
        <section aria-labelledby="discovered-heading" className="mt-10">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="discovered-heading" className="text-lg font-semibold text-ink">Public repositories</h2>
            <p className="text-sm text-muted">
              {repositories.length} available{existingRows.length > 0 ? `, ${existingRows.length} already imported` : ""}
            </p>
          </div>

          {repositories.length === 0 ? (
            <p className="mt-4 border-y border-line py-6 text-sm text-muted">
              No new public repositories were found for this owner.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-line border-y border-line">
              {repositories.map((repository) => (
                <li key={repository.id} className="flex flex-col gap-4 py-5 md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={repository.htmlUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-ink underline decoration-line underline-offset-4 hover:decoration-accent"
                      >
                        {repository.fullName}
                      </a>
                      {repository.isFork ? <span className="text-xs text-muted">Fork</span> : null}
                      {repository.isArchived ? <span className="text-xs text-muted">Archived</span> : null}
                    </div>
                    <p className="mt-1 max-w-2xl text-sm text-muted">
                      {repository.description || "No repository description provided."}
                    </p>
                    <p className="mt-2 text-xs text-muted">
                      {repository.language ?? "Language unavailable"} · {repository.stars} stars · Pushed {formatDate(repository.pushedAt)}
                    </p>
                  </div>
                  <ActionForm action={importGithubProjectAction} submitLabel="Import draft" variant="secondary">
                    <input type="hidden" name="repoSlug" value={repository.fullName} />
                  </ActionForm>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}
