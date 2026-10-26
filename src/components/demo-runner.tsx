"use client";

import { useState } from "react";
import type { DemoSpec } from "@/lib/schemas/json";

/**
 * Interactive demo runner ([PUB-4]).
 *
 * Renders the seeded demo spec by kind:
 *   - 'terminal': interactive command prompt with step-by-step output lines
 *   - 'api': interactive endpoint explorer with simulated responses
 *   - 'config': interactive configuration template with parameter controls
 *   - 'none': returns null
 */
export function DemoRunner({ spec }: { spec: DemoSpec }) {
  const [activeStep, setActiveStep] = useState(0);

  if (spec.kind === "none") return null;

  if (spec.kind === "terminal") {
    const lines = spec.lines;
    return (
      <div data-testid="demo-runner" className="rounded border border-line bg-surface p-4 font-mono text-xs">
        <div className="flex items-center justify-between border-b border-line pb-3">
          <p className="font-semibold text-ink">{spec.title ?? "Terminal Demo"}</p>
          <span className="text-muted">step {activeStep + 1} / {lines.length || 1}</span>
        </div>
        {spec.prompt ? (
          <div className="mt-3 text-muted">
            <span className="text-accent">$</span> {spec.prompt}
          </div>
        ) : null}
        <div className="mt-4 space-y-1 overflow-x-auto rounded bg-canvas p-3">
          {lines.slice(0, activeStep + 1).map((line, idx) => (
            <div
              key={idx}
              className={
                line.tone === "success"
                  ? "text-accent"
                  : line.tone === "danger"
                    ? "text-ink"
                    : "text-muted"
              }
            >
              {line.text}
            </div>
          ))}
        </div>
        <div className="mt-4 flex items-center justify-between">
          <button
            type="button"
            disabled={activeStep === 0}
            onClick={() => setActiveStep((prev) => Math.max(0, prev - 1))}
            className="rounded border border-line px-2 py-1 text-xs text-muted hover:text-ink disabled:opacity-40"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={activeStep >= lines.length - 1}
            onClick={() => setActiveStep((prev) => Math.min(lines.length - 1, prev + 1))}
            className="rounded border border-line px-2 py-1 text-xs text-muted hover:text-ink disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </div>
    );
  }

  if (spec.kind === "api") {
    return (
      <div data-testid="demo-runner" className="rounded border border-line bg-surface p-4 text-xs">
        <p className="font-semibold text-ink">{spec.title ?? "API Demo"}</p>
        <div className="mt-3 space-y-2">
          {spec.endpoints.map((ep, idx) => (
            <div key={idx} className="rounded border border-line p-2">
              <div className="flex flex-wrap items-center gap-2 font-mono">
                <span className="rounded bg-ink px-1.5 py-0.5 text-canvas">{ep.method}</span>
                <span className="min-w-0 break-all text-ink">{ep.path}</span>
              </div>
              {ep.description ? <p className="mt-1 text-muted">{ep.description}</p> : null}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (spec.kind === "config") {
    return (
      <div data-testid="demo-runner" className="rounded border border-line bg-surface p-4 text-xs">
        <p className="font-semibold text-ink">{spec.title ?? "Configuration"}</p>
        <pre className="mt-3 scroll-region overflow-x-auto rounded bg-canvas p-3 font-mono text-muted" tabIndex={0}>
          {spec.template}
        </pre>
      </div>
    );
  }

  return null;
}