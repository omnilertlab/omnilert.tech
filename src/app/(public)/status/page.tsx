import type { Metadata } from "next";
import { Badge, Section, SectionHeading } from "@/components/ui";
import { getStudioProfile } from "@/lib/content/studio";
import { buildStatusSummary, componentStateLabel, type ComponentState } from "@/lib/content/status";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Status",
  description: "Measured subsystem states, uptime bars, delivery ledger and AI cache hit rate.",
};

const TONES: Record<ComponentState, "success" | "warning" | "danger" | "neutral"> = {
  operational: "success",
  degraded: "warning",
  down: "danger",
  "not-configured": "neutral",
};

const numberFormat = new Intl.NumberFormat("en-US");

export default async function StatusPage() {
  const [studio, summary] = await Promise.all([getStudioProfile(), buildStatusSummary()]);
  const recordedDays = summary.uptime.days.filter((day) => day.recorded).length;

  return (
    <Section className="pt-16">
      <SectionHeading
        level={1}
        eyebrow="Status"
        title="System health."
        description="Every block below reads a real source: a live probe, the delivery ledger, or the AI run ledger. Blocks with no instrumented source say so instead of showing a green light."
      />

      <p className="mt-6 text-base leading-7 text-muted">
        {studio.studioName} · checked {summary.generatedAt} · platform health{" "}
        <span className="font-mono text-ink">{summary.health.status}</span> · migrations{" "}
        <span className="font-mono text-ink">{summary.health.migrationsApplied}</span> applied,{" "}
        <span className="font-mono text-ink">{summary.health.migrationsPending}</span> pending
      </p>

      <section aria-labelledby="components-heading" className="mt-12">
        <h2 id="components-heading" className="text-xs font-medium uppercase tracking-widest text-muted">
          Components
        </h2>
        <ul data-testid="status-components" className="mt-4 divide-y divide-line border-y border-line">
          {summary.components.map((component) => (
            <li key={component.key} className="flex flex-wrap items-start justify-between gap-3 py-4">
              <div className="min-w-0">
                <p className="text-sm text-ink">{component.label}</p>
                <p className="mt-1 text-base leading-7 text-muted">{component.detail}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {component.latencyMs !== null ? (
                  <span className="font-mono text-xs text-muted">{component.latencyMs} ms</span>
                ) : null}
                <Badge tone="neutral">{component.mode}</Badge>
                <Badge tone={TONES[component.state]}>{componentStateLabel(component.state)}</Badge>
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-base leading-7 text-muted">
          GitHub sync reports a configuration mode only: this build never polls GitHub, so no live state is claimed for it.
        </p>
      </section>

      <section aria-labelledby="uptime-heading" className="mt-12">
        <h2 id="uptime-heading" className="text-xs font-medium uppercase tracking-widest text-muted">
          90-day activity
        </h2>
        {summary.uptime.source === "unavailable" ? (
          <p data-testid="uptime-unavailable" className="mt-3 text-base leading-7 text-muted">
            Not instrumented: {summary.uptime.reason}. This build records no per-day availability, so no uptime bars are drawn.
          </p>
        ) : (
          <>
            <p className="mt-3 text-base leading-7 text-muted">
              {recordedDays} of {summary.uptime.days.length} days carry an analytics rollup. Empty days are gaps in the record, not
              perfect days.
            </p>
            <ol data-testid="uptime-bars" className="mt-4 flex h-16 items-end gap-px" aria-label="Daily pageviews, last 90 days">
              {summary.uptime.days.map((day) => {
                const max = Math.max(1, ...summary.uptime.days.map((entry) => entry.pageviews));
                const height = day.recorded ? Math.max(4, Math.round((day.pageviews / max) * 100)) : 0;
                // The bar is an SVG path, not an inline style: the strict document CSP
                // ([AUD-SEC-2]) forbids style attributes, and SVG geometry attributes
                // are not CSS, so the same rounded-top bar renders CSP-clean. The
                // path is drawn in a 0-100 viewBox with a 6-unit top radius and
                // stretched by preserveAspectRatio, matching the old rounded-t.
                const r = Math.min(6, height / 2);
                return (
                  <li
                    key={day.day}
                    title={day.recorded ? day.day + ": " + numberFormat.format(day.pageviews) + " pageviews" : day.day + ": not recorded"}
                    className="min-w-0.5 flex-1 self-stretch"
                  >
                    <svg aria-hidden="true" className="block h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
                      {day.recorded
                        ? <path d={"M0,100 V" + r + " Q0,0 " + r + ",0 H" + (100 - r) + " Q100,0 100," + r + " V100 Z"} className="fill-ink" />
                        : null}
                    </svg>
                  </li>
                );
              })}
            </ol>
          </>
        )}
      </section>

      <section aria-labelledby="sync-heading" className="mt-12">
        <h2 id="sync-heading" className="text-xs font-medium uppercase tracking-widest text-muted">
          Background runs
        </h2>
        <p className="mt-2 text-base leading-7 text-muted">
          Sourced from the AI run ledger, the only table in this build that records a background job with timings.
        </p>
        {summary.syncRuns.runs.length === 0 ? (
          <p data-testid="sync-empty" className="mt-3 text-base leading-7 text-muted">
            {summary.syncRuns.reason}
          </p>
        ) : (
          <div className="scroll-region mt-4 overflow-x-auto" tabIndex={0}>
          <table data-testid="sync-runs" className="w-full border-collapse text-sm">
            <caption className="sr-only">Most recent background runs</caption>
            <thead>
              <tr className="border-b border-line text-left text-xs uppercase tracking-widest text-muted">
                <th scope="col" className="py-2 pr-4 font-medium">Kind</th>
                <th scope="col" className="py-2 pr-4 font-medium">Model</th>
                <th scope="col" className="py-2 pr-4 font-medium">Status</th>
                <th scope="col" className="py-2 pr-4 text-right font-medium">Duration</th>
                <th scope="col" className="py-2 text-right font-medium">Started</th>
              </tr>
            </thead>
            <tbody>
              {summary.syncRuns.runs.map((run) => (
                <tr key={run.id} className="border-b border-line">
                  <td className="py-2 pr-4 text-ink">{run.kind}</td>
                  <td className="py-2 pr-4 font-mono text-xs text-muted">
                    {run.provider}/{run.model}
                  </td>
                  <td className="py-2 pr-4 text-muted">{run.status}</td>
                  <td className="py-2 pr-4 text-right font-mono text-xs text-muted">{numberFormat.format(run.durationMs)} ms</td>
                  <td className="py-2 text-right font-mono text-xs text-muted">{run.createdAt.slice(0, 19).replace("T", " ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
        <p className="mt-3 text-base leading-7 text-muted">
          Total recorded runs: <span className="font-mono text-ink">{numberFormat.format(summary.syncRuns.totalRuns)}</span>
        </p>
      </section>

      <section aria-labelledby="deliveries-heading" className="mt-12">
        <h2 id="deliveries-heading" className="text-xs font-medium uppercase tracking-widest text-muted">
          Webhook deliveries
        </h2>
        {summary.webhooks.deliveries.length === 0 ? (
          <p data-testid="deliveries-empty" className="mt-3 text-base leading-7 text-muted">
            {summary.webhooks.reason}
          </p>
        ) : (
          <div className="scroll-region mt-4 overflow-x-auto" tabIndex={0}>
          <table data-testid="webhook-deliveries" className="w-full border-collapse text-sm">
            <caption className="sr-only">Most recent outbound webhook deliveries</caption>
            <thead>
              <tr className="border-b border-line text-left text-xs uppercase tracking-widest text-muted">
                <th scope="col" className="py-2 pr-4 font-medium">Webhook</th>
                <th scope="col" className="py-2 pr-4 font-medium">Event</th>
                <th scope="col" className="py-2 pr-4 font-medium">Outcome</th>
                <th scope="col" className="py-2 pr-4 text-right font-medium">Attempt</th>
                <th scope="col" className="py-2 text-right font-medium">When</th>
              </tr>
            </thead>
            <tbody>
              {summary.webhooks.deliveries.map((delivery) => (
                <tr key={delivery.id} className="border-b border-line">
                  <td className="py-2 pr-4 text-ink">{delivery.webhookName}</td>
                  <td className="py-2 pr-4 font-mono text-xs text-muted">{delivery.event}</td>
                  <td className="py-2 pr-4 text-muted">
                    {delivery.outcome}
                    {delivery.responseStatus === null ? "" : " (" + delivery.responseStatus + ")"}
                  </td>
                  <td className="py-2 pr-4 text-right font-mono text-xs text-muted">{delivery.attempt}</td>
                  <td className="py-2 text-right font-mono text-xs text-muted">{delivery.createdAt.slice(0, 19).replace("T", " ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
        <p className="mt-3 text-base leading-7 text-muted">
          Success rate:{" "}
          <span className="font-mono text-ink">
            {summary.webhooks.successRatePct === null ? "undefined" : summary.webhooks.successRatePct + "%"}
          </span>{" "}
          across {numberFormat.format(summary.webhooks.totalDeliveries)} attempt(s).
        </p>
      </section>

      <section aria-labelledby="cache-heading" className="mt-12">
        <h2 id="cache-heading" className="text-xs font-medium uppercase tracking-widest text-muted">
          AI cache hit rate
        </h2>
        <p data-testid="ai-cache" className="mt-3 text-base leading-7 text-muted">
          {summary.aiCache.reason !== null ? (
            summary.aiCache.reason
          ) : (
            <>
              <span className="font-mono text-ink">{summary.aiCache.stats.hitRatePct}%</span> of{" "}
              {numberFormat.format(summary.aiCache.stats.runs)} run(s) reused a cache key already seen in the last{" "}
              {summary.aiCache.stats.windowDays} days ({numberFormat.format(summary.aiCache.stats.hits)} hits).
            </>
          )}
        </p>
      </section>
    </Section>
  );
}
