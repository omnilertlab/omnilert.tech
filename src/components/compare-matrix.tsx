"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * Side-by-side comparison drawer ([PUB-6]).
 *
 * The brief asks for a *drawer* over a maximum of three projects. The previous
 * version was an inline table with no dialog semantics: the cap was enforced in
 * a click handler only, Escape did nothing, focus never moved, and a keyboard
 * user could tab straight out of it.
 *
 * This version is a real dialog: three-project cap enforced in the state
 * reducer, focus moves in on open and returns to the trigger on close, Escape
 * closes, and the backdrop is a real button so a pointer user can dismiss it.
 */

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

export const MAX_COMPARE = 3;

const ROWS: Array<[string, (project: CompareProject) => string]> = [
  ["Status", (project) => project.status.replace(/_/g, " ")],
  ["Health score", (project) => String(project.healthScore)],
  ["Stars", (project) => project.stars.toLocaleString("en-US")],
  ["Commits / 30d", (project) => String(project.commits30d)],
  ["Docs", (project) => String(project.docsCount)],
  ["Releases", (project) => String(project.releasesCount)],
  ["Languages", (project) => project.languages.join(", ")],
];

/** Adding a fourth slug is a no-op: the cap lives here, not in the button. */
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

  useEffect(() => {
    if (!open) return;
    panelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const close = (): void => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <section aria-labelledby={uid + "-heading"} className="mt-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id={uid + "-heading"} className="text-2xl font-semibold tracking-tight text-ink">Compare projects</h2>
          <p className="mt-2 text-sm text-muted">Select up to {MAX_COMPARE} projects to compare engineering metrics side by side.</p>
        </div>
        <p className="text-xs font-medium uppercase tracking-widest text-muted" aria-live="polite">
          {selected.length} / {MAX_COMPARE} selected
        </p>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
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
                "rounded border px-3 py-1.5 text-xs font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                isSelected ? "border-ink bg-ink text-canvas" : "border-line text-muted hover:text-ink",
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
          className="rounded border border-ink bg-ink px-3 py-1.5 text-xs font-medium text-canvas focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          Open compare drawer
        </button>
        {chosen.length > 0 ? (
          <button
            type="button"
            onClick={() => setSelected([])}
            className="rounded border border-line px-3 py-1.5 text-xs font-medium text-muted hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            Clear selection
          </button>
        ) : (
          <p className="text-sm text-muted">No projects selected yet.</p>
        )}
      </div>

      {open ? (
        <div className="fixed inset-0 z-50 flex justify-end">
          <button
            type="button"
            aria-label="Close comparison drawer"
            onClick={close}
            className="absolute inset-0 bg-ink/40"
          />
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={uid + "-dialog"}
            tabIndex={-1}
            data-testid="compare-drawer"
            className="relative flex h-full w-full max-w-2xl flex-col overflow-y-auto border-l border-line bg-canvas p-6 shadow-xl focus:outline-none"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id={uid + "-dialog"} className="text-lg font-semibold tracking-tight text-ink">
                  Comparison ({chosen.length} of {MAX_COMPARE})
                </h2>
                <p className="mt-1 text-xs text-muted">Press Escape or use the close button to dismiss.</p>
              </div>
              <button
                type="button"
                onClick={close}
                className="rounded border border-line px-3 py-1.5 text-xs font-medium text-muted hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                Close
              </button>
            </div>

            {chosen.length === 0 ? (
              <p className="mt-6 text-sm text-muted">
                No projects selected yet. Choose up to {MAX_COMPARE} projects above to compare their
                engineering metrics side by side.
              </p>
            ) : null}

            <table className="mt-6 w-full border-collapse text-sm">
              <caption className="sr-only">Selected project comparison</caption>
              <thead className="text-left">
                <tr>
                  <th scope="col" className="border-b border-line py-2 pr-4 font-medium text-ink">Metric</th>
                  {chosen.map((project) => (
                    <th key={project.slug} scope="col" className="border-b border-line px-4 py-2 font-medium text-ink">
                      <Link href={"/projects/" + project.slug} className="hover:underline">{project.name}</Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ROWS.map(([label, read]) => (
                  <tr key={label}>
                    <th scope="row" className="border-b border-line py-2 pr-4 text-left font-normal text-muted">{label}</th>
                    {chosen.map((project) => (
                      <td key={project.slug + label} className="border-b border-line px-4 py-2 text-ink">{read(project)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </section>
  );
}