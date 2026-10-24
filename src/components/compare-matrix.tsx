"use client";

import { useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export interface CompareProject {
  slug: string;
  name: string;
  status: string;
  stars: number;
  commits30d: number;
  healthScore: number;
  docsCount: number;
  releasesCount: number;
  languages: string[];
}

const MAX = 3;

export function CompareMatrix({ projects }: { projects: CompareProject[] }) {
  const [selected, setSelected] = useState<string[]>([]);
  const chosen = projects.filter((project) => selected.includes(project.slug));

  function toggle(slug: string) {
    setSelected((current) => {
      if (current.includes(slug)) return current.filter((entry) => entry !== slug);
      if (current.length >= MAX) return current;
      return [...current, slug];
    });
  }

  return (
    <section aria-labelledby="compare-heading" className="mt-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="compare-heading" className="text-2xl font-semibold tracking-tight text-ink">Compare projects</h2>
          <p className="mt-2 text-sm text-muted">Select up to {MAX} projects to compare engineering metrics side by side.</p>
        </div>
        <p className="text-xs font-medium uppercase tracking-widest text-muted">{selected.length} / {MAX} selected</p>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {projects.map((project) => {
          const isSelected = selected.includes(project.slug);
          const disabled = !isSelected && selected.length >= MAX;
          return (
            <button
              key={project.slug}
              type="button"
              onClick={() => toggle(project.slug)}
              disabled={disabled}
              aria-pressed={isSelected}
              className={cn(
                "rounded border px-3 py-1.5 text-xs font-medium",
                isSelected ? "border-ink bg-ink text-canvas" : "border-line text-muted hover:text-ink",
                disabled && "opacity-40",
              )}
            >
              {project.name}
            </button>
          );
        })}
      </div>

      {chosen.length === 0 ? (
        <p className="mt-6 rounded border border-dashed border-line p-6 text-sm text-muted">
          No projects selected yet.
        </p>
      ) : (
        <div className="mt-6 overflow-x-auto rounded border border-line">
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">Selected project comparison</caption>
            <thead className="bg-surface text-left">
              <tr>
                <th scope="col" className="border-b border-line px-4 py-3 font-medium text-ink">Metric</th>
                {chosen.map((project) => (
                  <th key={project.slug} scope="col" className="border-b border-line px-4 py-3 font-medium text-ink">
                    <Link href={"/projects/" + project.slug} className="hover:underline">{project.name}</Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {([
                ["Status", (project: CompareProject) => project.status],
                ["Health score", (project: CompareProject) => String(project.healthScore)],
                ["Stars", (project: CompareProject) => project.stars.toLocaleString("en-US")],
                ["Commits / 30d", (project: CompareProject) => String(project.commits30d)],
                ["Docs", (project: CompareProject) => String(project.docsCount)],
                ["Releases", (project: CompareProject) => String(project.releasesCount)],
                ["Languages", (project: CompareProject) => project.languages.join(", ")],
              ] as Array<[string, (project: CompareProject) => string]>).map(([label, read]) => (
                <tr key={label}>
                  <th scope="row" className="border-b border-line px-4 py-3 text-left font-normal text-muted">{label}</th>
                  {chosen.map((project) => (
                    <td key={project.slug + label} className="border-b border-line px-4 py-3 text-ink">{read(project)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
