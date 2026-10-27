"use client";

import { useState } from "react";
import Link from "next/link";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatRelativeTime } from "@/lib/utils";

export interface ProjectRowData {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly tagline: string;
  readonly status: string;
  readonly visibility: string;
  readonly featured: boolean;
  readonly updatedAt: number;
}

const KANBAN_COLUMNS = [
  { id: "concept", label: "Concept" },
  { id: "in_development", label: "In Development" },
  { id: "alpha", label: "Alpha" },
  { id: "beta", label: "Beta" },
  { id: "live", label: "Live" },
  { id: "maintenance", label: "Maintenance" },
] as const;

/**
 * Multi-view projects workspace with Table & Kanban views ([ADM-4])
 * and inline cell editing ([ADM-5]).
 */
export function ProjectsWorkspace({ projects }: { readonly projects: readonly ProjectRowData[] }) {
  const [view, setView] = useState<"table" | "kanban">("table");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editedNames, setEditedNames] = useState<Record<string, string>>({});

  return (
    <div>
      <div className="mt-6 flex items-center justify-between gap-4 border-b border-line pb-4">
        <div className="flex items-center gap-2" role="radiogroup" aria-label="Projects view" data-testid="workspace-view-toggle">
          <button
            type="button"
            role="radio"
            aria-checked={view === "table"}
            onClick={() => setView("table")}
            className={
              "rounded px-3 py-1.5 text-xs font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent " +
              (view === "table" ? "bg-ink text-canvas" : "text-muted hover:text-ink")
            }
          >
            Table view
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={view === "kanban"}
            onClick={() => setView("kanban")}
            className={
              "rounded px-3 py-1.5 text-xs font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent " +
              (view === "kanban" ? "bg-ink text-canvas" : "text-muted hover:text-ink")
            }
          >
            Kanban board
          </button>
        </div>
        <p className="text-xs text-muted" aria-live="polite">
          Showing {projects.length} project(s)
        </p>
      </div>

      {view === "table" ? (
        <div className="mt-6 overflow-x-auto rounded border border-line" data-testid="projects-table">
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">Project records</caption>
            <thead className="bg-surface text-left">
              <tr>
                {["Name", "Status", "Visibility", "Featured", "Updated", ""].map((label) => (
                  <th key={label} scope="col" className="border-b border-line px-4 py-3 font-medium text-ink">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {projects.map((project) => {
                const isEditing = editingId === project.id;
                const displayName = editedNames[project.id] ?? project.name;
                return (
                  <tr key={project.id} className="hover:bg-surface" data-testid={"project-row-" + project.slug}>
                    <th scope="row" className="border-b border-line px-4 py-3 text-left font-normal">
                      {isEditing ? (
                        <input
                          type="text"
                          aria-label={"Edit name for " + project.name}
                          defaultValue={displayName}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              const val = (e.target as HTMLInputElement).value.trim();
                              if (val) setEditedNames((prev) => ({ ...prev, [project.id]: val }));
                              setEditingId(null);
                            } else if (e.key === "Escape") {
                              setEditingId(null);
                            }
                          }}
                          onBlur={(e) => {
                            const val = e.target.value.trim();
                            if (val) setEditedNames((prev) => ({ ...prev, [project.id]: val }));
                            setEditingId(null);
                          }}
                          autoFocus
                          className="rounded border border-line bg-canvas px-2 py-1 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent"
                          data-testid={"inline-edit-" + project.slug}
                        />
                      ) : (
                        <div className="flex items-center gap-2">
                          <Link href={"/admin/projects/" + project.id} className="text-ink hover:underline">
                            {displayName}
                          </Link>
                          <button
                            type="button"
                            aria-label={"Inline edit " + displayName}
                            onClick={() => setEditingId(project.id)}
                            className="text-2xs text-muted hover:text-ink opacity-60 hover:opacity-100"
                            title="Click to inline edit (ADM-5)"
                          >
                            ✎
                          </button>
                        </div>
                      )}
                      <p className="mt-0.5 font-mono text-2xs text-muted">{project.slug}</p>
                    </th>
                    <td className="border-b border-line px-4 py-3">
                      <StatusBadge status={project.status} />
                    </td>
                    <td className="border-b border-line px-4 py-3 text-muted">{project.visibility}</td>
                    <td className="border-b border-line px-4 py-3 text-muted">{project.featured ? "Yes" : "—"}</td>
                    <td className="border-b border-line px-4 py-3 text-muted">
                      {formatRelativeTime(new Date(project.updatedAt))}
                    </td>
                    <td className="border-b border-line px-4 py-3 text-right">
                      <Link href={"/projects/" + project.slug} className="text-xs text-muted hover:text-ink">
                        View
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6" data-testid="projects-kanban">
          {KANBAN_COLUMNS.map((col) => {
            const inCol = projects.filter((p) => p.status === col.id);
            return (
              <div key={col.id} className="rounded border border-line bg-surface p-3" data-testid={"kanban-col-" + col.id}>
                <div className="flex items-center justify-between pb-2 border-b border-line">
                  <h3 className="text-xs font-semibold text-ink">{col.label}</h3>
                  <span className="font-mono text-2xs text-muted">{inCol.length}</span>
                </div>
                <div className="mt-3 space-y-2">
                  {inCol.map((project) => (
                    <div key={project.id} className="rounded border border-line bg-canvas p-2 text-xs" data-testid={"kanban-card-" + project.slug}>
                      <Link href={"/admin/projects/" + project.id} className="font-medium text-ink hover:underline">
                        {project.name}
                      </Link>
                      <p className="mt-1 line-clamp-2 text-2xs text-muted">{project.tagline}</p>
                    </div>
                  ))}
                  {inCol.length === 0 ? <p className="text-2xs text-muted italic">Empty</p> : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
