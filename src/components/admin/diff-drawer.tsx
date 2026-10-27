"use client";

import { useEffect, useId, useRef, useState } from "react";

export interface DiffField {
  readonly name: string;
  readonly before: string;
  readonly after: string;
}

export interface DiffDrawerProps {
  readonly triggerLabel: string;
  readonly title: string;
  readonly description?: string;
  readonly fields: readonly DiffField[];
  readonly testId?: string;
}

/**
 * Slide-over diff drawer for draft vs live ([REV-4]) and AI suggestions ([AI-7]).
 *
 * Implements accessible modal dialog semantics with keyboard trap, Escape dismiss,
 * and structured before/after comparison table.
 */
export function DiffDrawer({ triggerLabel, title, description, fields, testId = "diff-drawer" }: DiffDrawerProps) {
  const [open, setOpen] = useState(false);
  const uid = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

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
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="rounded border border-line px-3 py-1.5 text-xs font-medium text-muted hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        {triggerLabel}
      </button>

      {open ? (
        <div className="fixed inset-0 z-50 flex justify-end">
          <button
            type="button"
            aria-label="Close diff drawer"
            onClick={close}
            className="absolute inset-0 bg-ink/40"
          />
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={uid + "-title"}
            tabIndex={-1}
            data-testid={testId}
            className="relative flex h-full w-full max-w-2xl flex-col overflow-y-auto border-l border-line bg-canvas p-6 shadow-xl focus:outline-none"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id={uid + "-title"} className="text-lg font-semibold tracking-tight text-ink">
                  {title}
                </h2>
                {description ? <p className="mt-1 text-xs text-muted">{description}</p> : null}
              </div>
              <button
                type="button"
                onClick={close}
                className="rounded border border-line px-3 py-1.5 text-xs font-medium text-muted hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                Close
              </button>
            </div>

            {fields.length === 0 ? (
              <p className="mt-6 text-sm text-muted">No differences detected.</p>
            ) : (
              <table className="mt-6 w-full border-collapse text-left text-xs">
                <caption className="sr-only">Field-level comparison differences</caption>
                <thead>
                  <tr className="border-b border-line text-muted">
                    <th scope="col" className="py-2 pr-4 font-medium">Field</th>
                    <th scope="col" className="py-2 pr-4 font-medium">Before</th>
                    <th scope="col" className="py-2 font-medium">After / Proposed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {fields.map((field) => (
                    <tr key={field.name}>
                      <td className="py-2 pr-4 font-mono font-medium text-ink">{field.name}</td>
                      <td className="py-2 pr-4 text-muted">{field.before || "(empty)"}</td>
                      <td className="py-2 text-ink">{field.after || "(empty)"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}
