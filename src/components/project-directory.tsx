"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { Reveal } from "@/components/reveal";
import { StatusBadge } from "@/components/ui/status-badge";

export interface DirectoryProject {
  slug: string;
  name: string;
  tagline: string;
  status: string;
  division: string;
  contentOrigin: "manual" | "github" | "demo";
  githubSyncedAt: Date | null;
  repositoryHref: string | null;
  docsCount?: number;
  releasesCount?: number;
  stack: string[];
  languages: string[];
}

const syncDateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function sourceLabel(project: DirectoryProject): string {
  if (project.contentOrigin === "github" && project.githubSyncedAt) {
    return "GitHub, synced " + syncDateFormat.format(project.githubSyncedAt);
  }
  if (project.repositoryHref) return "Repository linked";
  return project.contentOrigin === "demo" ? "Demonstration record" : "Founder-maintained record";
}

export function ProjectDirectory({ projects }: { projects: DirectoryProject[] }) {
  const [view, setView] = useState<"grid" | "table">("grid");
  const uid = useId();
  const showDocs = projects.some((project) => project.docsCount !== undefined);
  const showReleases = projects.some((project) => project.releasesCount !== undefined);

  return (
    <div className="mt-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          Showing {projects.length} project{projects.length === 1 ? "" : "s"}
        </p>
        <fieldset data-testid="view-toggle" className="flex items-center gap-2">
          <legend className="sr-only">Choose a directory presentation</legend>
          {(["grid", "table"] as const).map((option) => (
            <label
              key={option}
              className={cn(
                "inline-flex min-h-11 cursor-pointer items-center rounded-full border px-4 text-sm font-medium capitalize transition-colors duration-200 ease-micro focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring",
                view === option ? "border-frost bg-frost text-void" : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              <input
                type="radio"
                name={uid + "-view"}
                value={option}
                checked={view === option}
                onChange={() => setView(option)}
                className="sr-only"
              />
              {option}
            </label>
          ))}
        </fieldset>
      </div>

      <div key={view} data-testid="directory-view" className="editorial-view mt-5">
        {view === "table" ? (
          <div className="scroll-region overflow-x-auto border-y border-border" tabIndex={0}>
          <table data-testid="directory-table" className="w-full min-w-table border-collapse text-left text-sm">
            <caption className="sr-only">Public projects with source, publication and stack records</caption>
            <thead className="bg-surface">
              <tr>
                <th scope="col" className="border-b border-border px-4 py-3 font-medium text-foreground">Project</th>
                <th scope="col" className="border-b border-border px-4 py-3 font-medium text-foreground">Status</th>
                <th scope="col" className="border-b border-border px-4 py-3 font-medium text-foreground">Source</th>
                <th scope="col" className="border-b border-border px-4 py-3 font-medium text-foreground">Stack</th>
                {showDocs ? <th scope="col" className="border-b border-border px-4 py-3 text-right font-medium text-foreground">Docs</th> : null}
                {showReleases ? <th scope="col" className="border-b border-border px-4 py-3 text-right font-medium text-foreground">Releases</th> : null}
              </tr>
            </thead>
            <tbody>
              {projects.map((project) => (
                <tr key={project.slug} className="border-b border-border last:border-0">
                  <th scope="row" className="px-4 py-4 text-left font-normal">
                    <Link href={"/projects/" + project.slug} className="font-medium text-foreground hover:underline hover:underline-offset-4">
                      {project.name}
                    </Link>
                    <p className="mt-1 max-w-sm text-base leading-7 text-muted-foreground">{project.tagline}</p>
                  </th>
                  <td className="whitespace-nowrap px-4 py-4"><StatusBadge status={project.status} /></td>
                  <td className="px-4 py-4 text-muted-foreground">
                    {project.repositoryHref ? (
                      <a href={project.repositoryHref} target="_blank" rel="noreferrer noopener" className="inline-flex min-h-11 items-center hover:text-foreground hover:underline">
                        {sourceLabel(project)}
                      </a>
                    ) : sourceLabel(project)}
                  </td>
                  <td className="px-4 py-4 text-muted-foreground">{project.stack.slice(0, 4).join(", ") || "Not recorded"}</td>
                  {showDocs ? <td className="px-4 py-4 text-right tabular-nums text-muted-foreground">{project.docsCount}</td> : null}
                  {showReleases ? <td className="px-4 py-4 text-right tabular-nums text-muted-foreground">{project.releasesCount}</td> : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div data-testid="directory-grid" className="grid border-t border-border md:grid-cols-2">
          {projects.map((project, index) => (
            <Reveal
              as="article"
              key={project.slug}
              index={index}
              className="project-ledger-row flex min-w-0 flex-col border-b border-border py-7 md:odd:pr-8 md:even:border-l md:even:pl-8"
            >
              <p className="text-sm text-muted-foreground">{sourceLabel(project)}</p>
              <h2 className="project-ledger-row-name mt-2 text-heading-sm font-semibold tracking-tight text-foreground">
                <Link href={"/projects/" + project.slug} className="ghost-underline">{project.name}</Link>
              </h2>
              <p className="mt-3 text-base leading-7 text-muted-foreground">{project.tagline}</p>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <StatusBadge status={project.status} />
                <span className="text-sm text-muted-foreground">{project.division}</span>
              </div>
              <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-2 pt-5 text-sm text-muted-foreground">
                {showDocs ? <span className="font-mono text-xs tabular-nums">{project.docsCount} docs</span> : null}
                {showReleases ? <span className="font-mono text-xs tabular-nums">{project.releasesCount} releases</span> : null}
                {project.repositoryHref ? (
                  <a href={project.repositoryHref} target="_blank" rel="noreferrer noopener" className="ghost-underline inline-flex min-h-11 items-center font-medium text-foreground">
                    View source
                  </a>
                ) : null}
              </div>
            </Reveal>
          ))}
        </div>
      )}
      </div>
    </div>
  );
}
