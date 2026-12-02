"use client";

import { useEffect, useState } from "react";
import { Activity, Pause, Play } from "lucide-react";
import { z } from "zod";
import { Badge, Button, Metric } from "@/components/ui";
import { Sparkline } from "@/components/ui/sparkline";
import { Container } from "@/components/ui/section";

export interface PublicPulseCounters {
  pageviews7d: number;
  visitors7d: number;
  ctaClicks7d: number;
  days: number;
  projectsPublished: number;
  releasesPublished: number;
  waitlistConfirmed: number;
}

export interface StudioPulseProps {
  totalPublicProjects: number;
  liveProductionCount: number;
  totalStars: number;
  totalCommits30d: number;
  weeklyCommits12w: number[];
  meanHealthScore: number;
  initialCounters: PublicPulseCounters;
}

const pulseResponseSchema = z.object({
  ok: z.literal(true),
  pageviews7d: z.number().int().nonnegative(),
  visitors7d: z.number().int().nonnegative(),
  ctaClicks7d: z.number().int().nonnegative(),
  days: z.number().int().positive(),
  projectsPublished: z.number().int().nonnegative(),
  releasesPublished: z.number().int().nonnegative(),
  waitlistConfirmed: z.number().int().nonnegative(),
}).passthrough();

const formatCount = (value: number) => value.toLocaleString("en-US");

export function StudioPulse({
  totalPublicProjects,
  liveProductionCount,
  totalStars,
  totalCommits30d,
  weeklyCommits12w,
  meanHealthScore,
  initialCounters,
}: StudioPulseProps) {
  const [counters, setCounters] = useState(initialCounters);
  const [paused, setPaused] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [delayed, setDelayed] = useState(false);

  useEffect(() => {
    if (paused) return;
    let disposed = false;
    let timer: number | undefined;
    let controller: AbortController | undefined;

    function schedule() {
      if (disposed) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void refresh(), 60_000);
    }

    async function refresh() {
      if (disposed || document.hidden) {
        schedule();
        return;
      }
      controller?.abort();
      controller = new AbortController();
      try {
        const response = await fetch("/api/pulse", {
          cache: "no-store",
          headers: { Accept: "application/json" },
          signal: controller.signal,
        });
        if (response.status === 304) {
          setDelayed(false);
          return;
        }
        if (!response.ok) throw new Error("Pulse request failed");
        const payload = pulseResponseSchema.parse(await response.json());
        setCounters({
          pageviews7d: payload.pageviews7d,
          visitors7d: payload.visitors7d,
          ctaClicks7d: payload.ctaClicks7d,
          days: payload.days,
          projectsPublished: payload.projectsPublished,
          releasesPublished: payload.releasesPublished,
          waitlistConfirmed: payload.waitlistConfirmed,
        });
        setUpdatedAt(new Date());
        setDelayed(false);
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "AbortError")) setDelayed(true);
      } finally {
        schedule();
      }
    }

    function onVisibilityChange() {
      if (!document.hidden) void refresh();
    }

    document.addEventListener("visibilitychange", onVisibilityChange);
    void refresh();
    return () => {
      disposed = true;
      controller?.abort();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [paused]);

  const updateLabel = paused
    ? "Live updates paused"
    : delayed
      ? "Update delayed; showing the last confirmed counters"
      : updatedAt
        ? "Updated " + updatedAt.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })
        : "Refreshes every 60 seconds";

  return (
    <section aria-labelledby="studio-pulse-heading" className="border-b border-border bg-surface">
      <Container className="py-14 md:py-20">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <h2 id="studio-pulse-heading" className="text-balance text-3xl font-semibold tracking-tight text-foreground md:text-4xl">
              Studio pulse
            </h2>
            <p className="mt-4 max-w-prose text-base leading-7 text-muted-foreground">
              A public-only reading of portfolio output and anonymous site activity. No visitor identities, no private projects.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-micro uppercase text-muted-foreground">Studio telemetry</span>
            <Badge tone="success" dot>Public only</Badge>
          </div>
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-12">
          <div className="min-w-0 rounded-lg border border-border bg-background p-6 lg:col-span-8 md:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="font-mono text-micro uppercase text-muted-foreground">12-week commit activity</p>
                <p className="mt-3 text-4xl font-semibold tabular-nums tracking-tight text-foreground">
                  {formatCount(weeklyCommits12w.reduce((total, value) => total + value, 0))}
                </p>
                <p className="mt-1 text-base leading-6 text-muted-foreground">Commits across every public project</p>
              </div>
              <Activity aria-hidden="true" className="size-5 text-accent" strokeWidth={1.5} />
            </div>
            <Sparkline
              values={[...weeklyCommits12w]}
              label="12-week commit activity across the public portfolio"
              width={720}
              height={180}
              className="mt-8 h-40 w-full text-accent"
            />
            <div className="mt-4 flex items-center justify-between font-mono text-2xs uppercase text-muted-foreground">
              <span>12 weeks ago</span>
              <span>This week</span>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-x-6 gap-y-8 rounded-lg border border-border bg-background p-6 lg:col-span-4 md:p-8">
            <Metric label="Public projects" value={formatCount(totalPublicProjects)} />
            <Metric label="Live in production" value={formatCount(liveProductionCount)} />
            <Metric label="Stars" value={formatCount(totalStars)} />
            <Metric label="Commits / 30d" value={formatCount(totalCommits30d)} />
            <div className="col-span-2 border-t border-border pt-4 text-base leading-7 text-muted-foreground">
              <dt className="sr-only">Mean health</dt>
              <dd>Mean health {meanHealthScore.toFixed(1)} across the public portfolio.</dd>
            </div>
          </dl>
        </div>

        <div className="mt-6 flex flex-col gap-5 rounded-lg border border-border bg-background p-5 md:flex-row md:items-center md:justify-between md:p-6">
          <dl className="grid flex-1 grid-cols-1 gap-5 sm:grid-cols-3">
            <div>
              <dt className="font-mono text-micro uppercase text-muted-foreground">Public views / 7d</dt>
              <dd className="mt-2 text-2xl font-semibold tabular-nums text-foreground">{formatCount(counters.pageviews7d)}</dd>
            </div>
            <div>
              <dt className="font-mono text-micro uppercase text-muted-foreground">Published projects</dt>
              <dd className="mt-2 text-2xl font-semibold tabular-nums text-foreground">{formatCount(counters.projectsPublished)}</dd>
            </div>
            <div>
              <dt className="font-mono text-micro uppercase text-muted-foreground">Published releases</dt>
              <dd className="mt-2 text-2xl font-semibold tabular-nums text-foreground">{formatCount(counters.releasesPublished)}</dd>
            </div>
          </dl>
          <div className="flex shrink-0 flex-col items-start gap-3 md:items-end">
            <p role="status" className="font-mono text-2xs text-muted-foreground">{updateLabel}</p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setPaused((value) => !value)}
              aria-pressed={paused}
            >
              {paused ? <Play aria-hidden="true" className="size-3.5" /> : <Pause aria-hidden="true" className="size-3.5" />}
              {paused ? "Resume live updates" : "Pause live updates"}
            </Button>
          </div>
        </div>
      </Container>
    </section>
  );
}
