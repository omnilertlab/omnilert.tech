"use client";

import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";

export interface ExplorerProject {
  slug: string;
  name: string;
  stack: string[];
  languages: { name: string; percentage: number }[];
  stars: number;
  commits30d: number;
  healthScore: number;
}

const METRICS = ["stars", "commits30d", "healthScore"] as const;
type Metric = (typeof METRICS)[number];

const METRIC_LABELS: Record<Metric, string> = {
  stars: "Stars",
  commits30d: "Commits / 30d",
  healthScore: "Health score",
};

export function StackExplorer({ projects }: { projects: ExplorerProject[] }) {
  const [metric, setMetric] = useState<Metric>("healthScore");
  const [selectedStack, setSelectedStack] = useState<string | null>(null);

  const stacks = useMemo(() => {
    const counts = new Map<string, number>();
    for (const project of projects) {
      for (const item of project.stack) counts.set(item, (counts.get(item) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [projects]);

  const languages = useMemo(() => {
    const totals = new Map<string, number>();
    for (const project of projects) {
      for (const language of project.languages) {
        totals.set(language.name, (totals.get(language.name) ?? 0) + language.percentage);
      }
    }
    return [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
  }, [projects]);

  const visible = selectedStack ? projects.filter((project) => project.stack.includes(selectedStack)) : projects;
  const max = Math.max(1, ...visible.map((project) => project[metric]));

  return (
    <div className="mt-10 grid gap-10 md:grid-cols-12">
      <div className="md:col-span-4">
        <fieldset>
          <legend className="text-xs font-medium uppercase tracking-widest text-muted">Rank by</legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {METRICS.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setMetric(option)}
                aria-pressed={metric === option}
                className={cn(
                  "rounded border px-3 py-1.5 text-xs font-medium",
                  metric === option ? "border-ink bg-ink text-canvas" : "border-line text-muted hover:text-ink",
                )}
              >
                {METRIC_LABELS[option]}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="mt-8">
          <p className="text-xs font-medium uppercase tracking-widest text-muted">Filter by stack</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedStack(null)}
              aria-pressed={selectedStack === null}
              className={cn("rounded border px-2 py-1 text-xs", selectedStack === null ? "border-ink text-ink" : "border-line text-muted hover:text-ink")}
            >
              All
            </button>
            {stacks.map(([name, count]) => (
              <button
                key={name}
                type="button"
                onClick={() => setSelectedStack(name)}
                aria-pressed={selectedStack === name}
                className={cn("rounded border px-2 py-1 text-xs", selectedStack === name ? "border-ink text-ink" : "border-line text-muted hover:text-ink")}
              >
                {name} <span className="text-muted">({count})</span>
              </button>
            ))}
          </div>
        </div>

        <div className="mt-8">
          <p className="text-xs font-medium uppercase tracking-widest text-muted">Language footprint</p>
          <ul className="mt-3 space-y-2">
            {languages.map(([name, total]) => (
              <li key={name} className="flex items-center gap-3 text-xs">
                <span className="w-24 shrink-0 text-ink">{name}</span>
                <span className="h-1.5 flex-1 overflow-hidden rounded bg-line">
                  <span className="block h-full bg-ink" style={{ width: Math.min(100, total) + "%" }} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="md:col-span-8">
        <ol className="space-y-3">
          {[...visible].sort((a, b) => b[metric] - a[metric]).map((project) => (
            <li key={project.slug} className="rounded border border-line p-4">
              <div className="flex items-center justify-between gap-4">
                <span className="text-sm font-medium text-ink">{project.name}</span>
                <span className="font-mono text-sm text-ink">{project[metric].toLocaleString("en-US")}</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded bg-line">
                <div className="h-full bg-accent" style={{ width: Math.round((project[metric] / max) * 100) + "%" }} />
              </div>
            </li>
          ))}
        </ol>
        {visible.length === 0 ? <p className="text-sm text-muted">No projects use that stack entry.</p> : null}
      </div>
    </div>
  );
}
