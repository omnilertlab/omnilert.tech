"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { HealthBadge } from "@/components/ui/health-badge";
import { StatusBadge } from "@/components/ui/status-badge";

/**
 * Grid/table toggle for the project directory ([PUB-6]).
 *
 * The brief asks for both presentations. The grid was the only one that existed,
 * so a visitor comparing eight projects had to scroll a bento wall; the table
 * view puts the same rows in one scannable matrix.
 *
 * Both views render the same data. The toggle is a real radio group inside a
 * labelled group, so it is operable from the keyboard and announced correctly.
 */

export interface DirectoryProject {
  slug: string;
  name: string;
  tagline: string;
  status: string;
  division: string;
  stars: number;
  commits30d: number;
  healthScore: number;
  latestRelease: string | null;
  languages: string[];
}

const numberFormat = new Intl.NumberFormat("en-US");

export function ProjectDirectory({ projects }: { projects: DirectoryProject[] }) {
  const [view, setView] = useState<"grid" | "table">("grid");
  const uid = useId();

  return (
    <div className="mt-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted">
          Showing {projects.length} project{projects.length === 1 ? "" : "s"}
        </p>
        <fieldset data-testid="view-toggle" className="flex items-center gap-2">
          <legend className="sr-only">Choose a directory presentation</legend>
          {(["grid", "table"] as const).map((option) => (
            <label
              key={option}
              className={cn(
                "cursor-pointer rounded border px-3 py-1.5 text-xs font-medium capitalize",
                view === option ? "border-ink bg-ink text-canvas" : "border-line text-muted hover:text-ink",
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

      {view === "table" ? (
        <div className="mt-4 scroll-region overflow-x-auto rounded border border-line" tabIndex={0}>
          <table data-testid="directory-table" className="w-full border-collapse text-sm">
            <caption className="sr-only">Every public project with its headline metrics</caption>
            <thead className="bg-surface text-left">
              <tr>
                <th scope="col" className="border-b border-line px-4 py-3 font-medium text-ink">Project</th>
                <th scope="col" className="border-b border-line px-4 py-3 font-medium text-ink">Division</th>
                <th scope="col" className="border-b border-line px-4 py-3 font-medium text-ink">Status</th>
                <th scope="col" className="border-b border-line px-4 py-3 text-right font-medium text-ink">Stars</th>
                <th scope="col" className="border-b border-line px-4 py-3 text-right font-medium text-ink">Commits / 30d</th>
                <th scope="col" className="border-b border-line px-4 py-3 font-medium text-ink">Health</th>
                <th scope="col" className="border-b border-line px-4 py-3 font-medium text-ink">Release</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((project) => (
                <tr key={project.slug} className="border-b border-line last:border-0">
                  <th scope="row" className="px-4 py-3 text-left font-normal">
                    <Link href={"/projects/" + project.slug} className="font-medium text-ink hover:underline">
                      {project.name}
                    </Link>
                    <p className="mt-1 max-w-xs text-xs text-muted">{project.tagline}</p>
                  </th>
                  <td className="px-4 py-3 text-muted">{project.division}</td>
                  <td className="px-4 py-3"><StatusBadge status={project.status} /></td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-ink">{numberFormat.format(project.stars)}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-ink">{numberFormat.format(project.commits30d)}</td>
                  <td className="px-4 py-3"><HealthBadge score={project.healthScore} /></td>
                  <td className="px-4 py-3 font-mono text-xs text-muted">{project.latestRelease ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div data-testid="directory-grid" className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((project) => (
            <article key={project.slug} className="rounded border border-line p-4">
              <div className="flex items-start justify-between gap-3">
                <Link href={"/projects/" + project.slug} className="text-sm font-medium text-ink hover:underline">
                  {project.name}
                </Link>
                <HealthBadge score={project.healthScore} />
              </div>
              <p className="mt-2 text-sm text-muted">{project.tagline}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <StatusBadge status={project.status} />
                <span className="text-xs text-muted">{project.division}</span>
              </div>
              <dl className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                <div className="flex gap-1">
                  <dt>Stars</dt>
                  <dd className="font-mono text-ink">{numberFormat.format(project.stars)}</dd>
                </div>
                <div className="flex gap-1">
                  <dt>Commits</dt>
                  <dd className="font-mono text-ink">{numberFormat.format(project.commits30d)}</dd>
                </div>
                <div className="flex gap-1">
                  <dt>Release</dt>
                  <dd className="font-mono text-ink">{project.latestRelease ?? "—"}</dd>
                </div>
              </dl>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
