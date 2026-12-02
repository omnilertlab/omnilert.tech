"use client";

import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { ControlledField, ControlledSelect } from "@/components/admin/fields";

/**
 * Audit explorer ([ADM-14]): filter, inspect and export.
 *
 * The server ships a bounded page of rows; filtering, the JSON diff inspector and
 * the CSV/JSON downloads all run here so an operator can triage without another
 * round trip. Nothing is mutated: the log is append-only and this view only
 * projects it.
 */
export interface AuditRow {
  readonly id: string;
  readonly createdAt: number;
  readonly actorLabel: string;
  readonly action: string;
  readonly entityType: string;
  readonly entityId: string;
  readonly beforeJson: string | null;
  readonly afterJson: string | null;
  readonly metadataJson: string | null;
}

function pretty(raw: string | null): string {
  if (!raw) return "";
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

function download(name: string, mime: string, body: string) {
  const blob = new Blob([body], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}

function toCsv(rows: readonly AuditRow[]): string {
  const header = ["when", "actor", "action", "entity_type", "entity_id"];
  const cell = (value: string) => (/[",\n]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value);
  const lines = rows.map((row) =>
    [new Date(row.createdAt).toISOString(), row.actorLabel, row.action, row.entityType, row.entityId].map(cell).join(","),
  );
  return [header.join(","), ...lines].join("\r\n") + "\r\n";
}

export function ActivityClient({ rows }: { rows: readonly AuditRow[] }) {
  const [action, setAction] = useState("all");
  const [entityType, setEntityType] = useState("all");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  const actions = useMemo(() => Array.from(new Set(rows.map((row) => row.action))).sort(), [rows]);
  const entities = useMemo(() => Array.from(new Set(rows.map((row) => row.entityType))).sort(), [rows]);

  const visible = useMemo(
    () =>
      rows.filter((row) => {
        if (action !== "all" && row.action !== action) return false;
        if (entityType !== "all" && row.entityType !== entityType) return false;
        if (query.trim().length > 0) {
          const needle = query.trim().toLowerCase();
          const haystack = (row.actorLabel + " " + row.action + " " + row.entityType + " " + row.entityId).toLowerCase();
          if (!haystack.includes(needle)) return false;
        }
        return true;
      }),
    [rows, action, entityType, query],
  );

  const open = rows.find((row) => row.id === openId) ?? null;

  return (
    <div className="mt-8">
      <div className="flex flex-wrap items-end gap-4">
        <ControlledField label="Search" name="q" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="actor, action or entity id" />
        <ControlledSelect label="Action" name="action" value={action} onChange={(event) => setAction(event.target.value)} options={["all", ...actions]} />
        <ControlledSelect label="Entity" name="entityType" value={entityType} onChange={(event) => setEntityType(event.target.value)} options={["all", ...entities]} />
        <div className="flex gap-2 pb-1">
          <button type="button" className="rounded border border-line px-3 py-1.5 text-sm text-ink" onClick={() => download("audit-log.csv", "text/csv", toCsv(visible))}>
            Export CSV
          </button>
          <button type="button" className="rounded border border-line px-3 py-1.5 text-sm text-ink" onClick={() => download("audit-log.json", "application/json", JSON.stringify(visible, null, 2))}>
            Export JSON
          </button>
        </div>
      </div>

      <p className="mt-4 text-xs text-muted">{visible.length} of {rows.length} entries shown.</p>

      <div className="mt-4 overflow-x-auto rounded border border-line">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">Audit log entries</caption>
          <thead className="bg-surface text-left">
            <tr>
              {["When", "Actor", "Action", "Entity", "Entity id", ""].map((label) => (
                <th key={label} scope="col" className="border-b border-line px-4 py-3 font-medium text-ink">{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr key={row.id}>
                <td className="border-b border-line px-4 py-2 text-muted">{new Date(row.createdAt).toISOString().replace("T", " ").slice(0, 19)}</td>
                <td className="border-b border-line px-4 py-2 text-ink">{row.actorLabel}</td>
                <td className="border-b border-line px-4 py-2"><Badge tone="neutral">{row.action}</Badge></td>
                <td className="border-b border-line px-4 py-2 text-muted">{row.entityType}</td>
                <td className="border-b border-line px-4 py-2 font-mono text-2xs text-muted">{row.entityId || "—"}</td>
                <td className="border-b border-line px-4 py-2 text-right">
                  <button type="button" className="text-sm text-accent hover:underline" onClick={() => setOpenId(row.id)} aria-haspopup="dialog">
                    diff
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {open ? (
        <div className="surface-blur fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-canvas/80 p-4 pt-16 backdrop-blur-sm" role="presentation" onClick={() => setOpenId(null)}>
          <div role="dialog" aria-modal="true" aria-label={"Audit entry " + open.action} className="w-full max-w-3xl rounded border border-line bg-surface p-6 shadow-xl" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-ink">{open.action}</h2>
                <p className="mt-1 text-xs text-muted">{open.actorLabel} · {open.entityType} · {open.entityId || "no entity id"} · {new Date(open.createdAt).toISOString()}</p>
              </div>
              <button type="button" className="rounded border border-line px-3 py-1 text-sm text-ink" onClick={() => setOpenId(null)}>
                Close
              </button>
            </div>
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              <section aria-label="Before">
                <h3 className="text-2xs uppercase tracking-widest text-muted">Before</h3>
                <pre className="mt-2 max-h-72 overflow-auto rounded border border-line bg-canvas p-3 font-mono text-2xs text-ink">{pretty(open.beforeJson) || "no snapshot"}</pre>
              </section>
              <section aria-label="After">
                <h3 className="text-2xs uppercase tracking-widest text-muted">After</h3>
                <pre className="mt-2 max-h-72 overflow-auto rounded border border-line bg-canvas p-3 font-mono text-2xs text-ink">{pretty(open.afterJson) || "no snapshot"}</pre>
              </section>
            </div>
            {open.metadataJson ? (
              <section aria-label="Metadata" className="mt-4">
                <h3 className="text-2xs uppercase tracking-widest text-muted">Metadata</h3>
                <pre className="mt-2 max-h-48 overflow-auto rounded border border-line bg-canvas p-3 font-mono text-2xs text-ink">{pretty(open.metadataJson)}</pre>
              </section>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
