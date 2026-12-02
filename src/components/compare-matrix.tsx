"use client";

import { useId, useRef, useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { Modal } from "@/components/ui/dialog";

export interface CompareProject {
  slug: string;
  name: string;
  status: string;
  contentOrigin: "manual" | "github" | "demo";
  githubSyncedAt: Date | null;
  repositoryHref: string | null;
  docsCount?: number;
  releasesCount?: number;
  stack: string[];
  languages: string[];
}

export const MAX_COMPARE = 3;

const syncDateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function sourceLabel(project: CompareProject): string {
  if (project.contentOrigin === "github" && project.githubSyncedAt) {
    return "GitHub, synced " + syncDateFormat.format(project.githubSyncedAt);
  }
  if (project.repositoryHref) return "Repository linked";
  return project.contentOrigin === "demo" ? "Demonstration record" : "Founder-maintained record";
}

const ROWS: Array<[string, (project: CompareProject) => string]> = [
  ["Status", (project) => project.status.replace(/_/g, " ")],
  ["Source", sourceLabel],
  ["Stack", (project) => project.stack.join(", ") || "Not recorded"],
  ["Languages", (project) => project.languages.join(", ") || "Not recorded"],
];

export function toggleSelection(current: readonly string[], slug: string): string[] {
  if (current.includes(slug)) return current.filter((entry) => entry !== slug);
  if (current.length >= MAX_COMPARE) return [...current];
  return [...current, slug];
}

export function CompareMatrix({ projects }: { projects: CompareProject[] }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const uid = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const chosen = projects.filter((project) => selected.includes(project.slug));
  const rows: Array<[string, (project: CompareProject) => string]> = [
    ...ROWS.slice(0, 2),
    ...(projects.some((project) => project.docsCount !== undefined)
      ? [["Docs", (project: CompareProject) => String(project.docsCount)] as [string, (project: CompareProject) => string]]
      : []),
    ...(projects.some((project) => project.releasesCount !== undefined)
      ? [["Releases", (project: CompareProject) => String(project.releasesCount)] as [string, (project: CompareProject) => string]]
      : []),
    ...ROWS.slice(2),
  ];

  return (
    <section aria-labelledby={uid + "-heading"} className="mt-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id={uid + "-heading"} className="text-2xl font-semibold tracking-tight text-foreground">Compare projects</h2>
          <p className="mt-2 max-w-prose text-base leading-7 text-muted-foreground">
            Select up to {MAX_COMPARE} projects to compare their source, status and published records.
          </p>
        </div>
        <p className="text-sm font-medium text-muted-foreground" aria-live="polite">
          {selected.length} / {MAX_COMPARE} selected
        </p>
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        {projects.map((project) => {
          const isSelected = selected.includes(project.slug);
          const disabled = !isSelected && selected.length >= MAX_COMPARE;
          return (
            <button
              key={project.slug}
              type="button"
              onClick={() => setSelected((current) => toggleSelection(current, project.slug))}
              disabled={disabled}
              aria-pressed={isSelected}
              aria-describedby={disabled ? uid + "-cap" : undefined}
              className={cn(
                "min-h-11 rounded-md border px-4 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                isSelected ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground hover:text-foreground",
                disabled && "opacity-40",
              )}
            >
              {project.name}
            </button>
          );
        })}
      </div>
      <p id={uid + "-cap"} className="sr-only">
        At most {MAX_COMPARE} projects can be compared at once. Deselect one to choose another.
      </p>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button
          ref={triggerRef}
          type="button"
          aria-describedby={chosen.length === 0 ? uid + "-empty" : undefined}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(true)}
          className="min-h-11 rounded-md border border-foreground bg-foreground px-4 text-sm font-medium text-background focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          Open compare drawer
        </button>
        {chosen.length > 0 ? (
          <button
            type="button"
            onClick={() => setSelected([])}
            className="min-h-11 rounded-md border border-border px-4 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Clear selection
          </button>
        ) : (
          <p id={uid + "-empty"} className="text-base text-muted-foreground">No projects selected yet.</p>
        )}
      </div>

      <Modal
        open={open}
        onOpenChange={setOpen}
        title={"Comparison (" + chosen.length + " of " + MAX_COMPARE + ")"}
        description="Compare selected projects' source and publication records. Press Escape or use the close button to dismiss."
        closeLabel="Close"
        className="inset-x-auto bottom-0 right-0 top-0 m-0 h-full w-full max-w-2xl rounded-none border-0 p-0"
        initialFocusRef={panelRef}
        returnFocusRef={triggerRef}
        contentRef={panelRef}
        contentTestId="compare-drawer"
      >
        <div className="min-h-0 flex-1 overflow-y-auto p-6">
          {chosen.length === 0 ? (
            <p className="text-base leading-7 text-muted-foreground">
              No projects selected yet. Choose up to {MAX_COMPARE} projects above to compare their source and publication records.
            </p>
          ) : null}

          <table className={cn("w-full border-collapse text-base", chosen.length === 0 && "mt-6")}>
            <caption className="sr-only">Selected project comparison</caption>
            <thead className="text-left">
              <tr>
                <th scope="col" className="border-b border-border py-3 pr-4 font-medium text-foreground">Record</th>
                {chosen.map((project) => (
                  <th key={project.slug} scope="col" className="border-b border-border px-4 py-3 font-medium text-foreground">
                    <Link href={"/projects/" + project.slug} className="underline-offset-4 hover:underline">{project.name}</Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, read]) => (
                <tr key={label}>
                  <th scope="row" className="border-b border-border py-3 pr-4 text-left font-normal text-muted-foreground">{label}</th>
                  {chosen.map((project) => (
                    <td key={project.slug + label} className="border-b border-border px-4 py-3 text-foreground">{read(project)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Modal>
    </section>
  );
}
