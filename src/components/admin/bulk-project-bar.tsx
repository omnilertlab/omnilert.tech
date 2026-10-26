"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import {
  batchArchiveProjectsAction,
  batchUpdateProjectsAction,
  exportProjectsAction,
  type ActionResult,
} from "@/app/(admin)/_actions/p8-actions";

/**
 * Floating multi-select bulk action bar ([ADM-6]).
 *
 * Range-select with Shift+Click and select-all with Ctrl/Cmd+A, then batch-change
 * status, division, visibility or featured state, export the selection as JSON, or
 * archive it. The bar is a real dialog-free toolbar: it appears when something is
 * selected, exposes its count through a live region, and every control is a button.
 */
export interface BulkProject {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly status: string;
  readonly visibility: string;
  readonly featured: boolean;
}

const FIELD_OPTIONS = [
  { field: "status", label: "Status", values: ["concept", "in_development", "alpha", "beta", "live", "maintenance", "deprecated", "archived"] },
  { field: "visibility", label: "Visibility", values: ["public", "unlisted", "private"] },
  { field: "featured", label: "Featured", values: ["true", "false"] },
] as const;

export function BulkProjectBar({ projects }: { projects: readonly BulkProject[] }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [lastIndex, setLastIndex] = useState<number | null>(null);
  const [field, setField] = useState<string>("status");
  const [value, setValue] = useState<string>("live");
  const [result, setResult] = useState<ActionResult | null>(null);
  const [pending, startTransition] = useTransition();
  const barRef = useRef<HTMLDivElement | null>(null);

  const activeField = FIELD_OPTIONS.find((option) => option.field === field) ?? FIELD_OPTIONS[0];

  function toggle(index: number, shiftKey: boolean): void {
    const project = projects[index];
    if (!project) return;
    setSelected((prev) => {
      if (shiftKey && lastIndex !== null) {
        const [from, to] = lastIndex < index ? [lastIndex, index] : [index, lastIndex];
        const range = projects.slice(from, to + 1).map((item) => item.id);
        const next = new Set(prev);
        for (const id of range) next.add(id);
        return [...next];
      }
      return prev.includes(project.id) ? prev.filter((id) => id !== project.id) : [...prev, project.id];
    });
    setLastIndex(index);
  }

  // Ctrl/Cmd+A selects everything, matching the brief's select-all affordance.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "a") {
        // Skip only real text entry, so the accelerator still works while a
        // checkbox (the control the operator actually clicked) holds focus.
        const target = event.target as HTMLElement | null;
        const tag = target?.tagName;
        const type = (target as HTMLInputElement | null)?.type ?? "";
        const typing =
          tag === "TEXTAREA" ||
          Boolean(target?.isContentEditable) ||
          (tag === "INPUT" && !["checkbox", "radio", "button", "submit"].includes(type));
        if (typing) return;
        event.preventDefault();
        setSelected(projects.map((project) => project.id));
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [projects]);

  // Batch writes go through the same server actions as every other console form,
  // so the middleware's server-action exemption ([SEC-4]) covers them too.
  function submit(action: (formData: FormData) => Promise<ActionResult>, extra?: Record<string, string>): void {
    const formData = new FormData();
    for (const id of selected) formData.append("projectIds", id);
    formData.append("field", field);
    formData.append("value", value);
    for (const [key, val] of Object.entries(extra ?? {})) formData.append(key, val);
    startTransition(async () => {
      const outcome = await action(formData);
      setResult(outcome);
      if (outcome.ok) setSelected([]);
    });
  }

  return (
    <>
      <ul className="mt-8 divide-y divide-line rounded border border-line" data-testid="bulk-project-list">
        {projects.map((project, index) => {
          const isSelected = selected.includes(project.id);
          return (
            <li key={project.id} className={isSelected ? "bg-canvas" : undefined}>
              <label className="flex cursor-pointer items-center gap-3 px-4 py-3 text-sm">
                <input
                  type="checkbox"
                  name="projectIds"
                  value={project.id}
                  // A controlled checkbox whose onChange is a no-op and whose onClick
                  // calls preventDefault never changes its DOM state, so it lies to
                  // assistive tech and to anyone clicking the row ([ADM-6]). Drive the
                  // state from onChange, which fires for mouse, keyboard and
                  // programmatic activation alike; shift still means range-select.
                  onChange={(event) => {
                    toggle(index, (event.nativeEvent as MouseEvent).shiftKey === true);
                  }}
                  className="h-4 w-4 rounded border border-line"
                  aria-label={"Select " + project.name}
                />
                <span className="text-ink">{project.name}</span>
                <span className="font-mono text-2xs text-muted">{project.slug}</span>
                {/* Current values, so a batch change is made against what the
                    operator can actually see rather than from memory. */}
                <span className="ml-auto flex gap-3 text-2xs uppercase tracking-widest text-muted">
                  <span>{project.status.replace(/_/g, " ")}</span>
                  <span>{project.visibility}</span>
                  <span>Featured: {project.featured ? "Yes" : "No"}</span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>

      <p className="mt-2 text-xs text-muted">
        Shift-click to select a range, or press Ctrl/Cmd+A to select all {projects.length}.
      </p>

      {selected.length > 0 ? (
        <div
          ref={barRef}
          role="toolbar"
          aria-label="Bulk actions"
          data-testid="bulk-action-bar"
          className="sticky bottom-4 mt-4 flex flex-wrap items-end gap-3 rounded border border-ink bg-ink px-4 py-3 text-canvas shadow-lg"
        >
          <p aria-live="polite" className="text-xs font-medium">
            {selected.length} selected
          </p>

          <label className="text-xs">
            <span className="sr-only">Field to change</span>
            <select
              value={field}
              onChange={(event) => {
                setField(event.target.value);
                const next = FIELD_OPTIONS.find((option) => option.field === event.target.value);
                setValue(next?.values[0] ?? "");
              }}
              className="rounded border border-canvas bg-ink px-2 py-1 text-xs text-canvas"
            >
              {FIELD_OPTIONS.map((option) => (
                <option key={option.field} value={option.field}>{option.label}</option>
              ))}
            </select>
          </label>

          <label className="text-xs">
            <span className="sr-only">New value</span>
            <select
              value={value}
              onChange={(event) => setValue(event.target.value)}
              className="rounded border border-canvas bg-ink px-2 py-1 text-xs text-canvas"
            >
              {activeField.values.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
          </label>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={pending}
            onClick={() => submit(batchUpdateProjectsAction)}
          >
            {pending ? "Applying…" : "Apply"}
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={pending}
            onClick={() => submit(exportProjectsAction)}
          >
            Export JSON
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={pending}
            onClick={() => {
              if (!window.confirm("Archive " + String(selected.length) + " project(s)?")) return;
              submit(batchArchiveProjectsAction);
            }}
          >
            Archive
          </Button>

          <Button type="button" variant="ghost" size="sm" onClick={() => setSelected([])}>
            Clear
          </Button>
        </div>
      ) : null}

      {/* The outcome lives outside the bar: a successful batch clears the selection,
          which unmounts the bar, and the message must survive that. */}
      {result ? (
        <p
          role={result.ok ? "status" : "alert"}
          data-testid="bulk-result"
          className={result.ok ? "mt-3 text-xs text-muted" : "mt-3 text-xs text-danger"}
        >
          {result.ok ? result.message.slice(0, 400) : result.message}
        </p>
      ) : null}
    </>
  );
}