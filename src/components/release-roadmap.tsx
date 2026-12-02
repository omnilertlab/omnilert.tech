import Link from "next/link";
import { ArrowUpRight, FlaskConical } from "lucide-react";
import { Badge } from "@/components/ui";
import { Container } from "@/components/ui/section";
import { RoadmapStatusBadge } from "@/components/ui/roadmap-status-badge";

export interface ReleasePreview {
  id: string;
  projectSlug: string;
  projectName: string;
  version: string;
  title: string;
  isPrerelease: boolean;
  releasedAt: Date;
}

export interface RoadmapPreview {
  id: string;
  projectSlug: string;
  projectName: string;
  title: string;
  description: string;
  status: string;
  quarterLabel: string | null;
}

export interface ReleaseRoadmapProps {
  releases: ReleasePreview[];
  roadmap: RoadmapPreview[];
  releasesEnabled?: boolean;
  roadmapEnabled?: boolean;
}

export function ReleaseRoadmap({
  releases,
  roadmap,
  releasesEnabled = true,
  roadmapEnabled = true,
}: ReleaseRoadmapProps) {
  if (!releasesEnabled && !roadmapEnabled) return null;

  const bothColumns = releasesEnabled && roadmapEnabled;
  const heading = bothColumns
    ? "Latest releases and roadmap"
    : releasesEnabled
      ? "Latest releases"
      : "On the roadmap";

  return (
    <section aria-labelledby="release-roadmap-heading" className="border-t border-border bg-surface">
      <Container className="py-14 md:py-20 xl:py-24">
        <div className="max-w-3xl">
          <h2 id="release-roadmap-heading" className="text-balance text-3xl font-semibold tracking-tight text-foreground md:text-4xl">
            {heading}
          </h2>
          <p className="mt-4 max-w-prose text-base leading-7 text-muted-foreground">
            What just shipped, what is in progress, and where the public portfolio is heading next.
          </p>
        </div>

        <div
          data-testid="release-roadmap-ledger"
          className={"mt-10 grid border-y border-border bg-background" + (bothColumns ? " lg:grid-cols-2" : "")}
        >
          {releasesEnabled ? (
            <div className={bothColumns ? "p-6 md:p-8 lg:border-r lg:border-border" : "p-6 md:p-8"}>
              <div className="flex items-center justify-between gap-4">
                <h3 className="text-lg font-semibold text-foreground">Latest releases</h3>
                <Link href="/changelog" className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
                  Full changelog
                  <ArrowUpRight aria-hidden="true" className="size-4" />
                </Link>
              </div>
              {releases.length > 0 ? (
                <ol className="mt-6 divide-y divide-border border-t border-border">
                  {releases.map((release) => (
                    <li key={release.id} className="py-5">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                        <Link href={"/projects/" + release.projectSlug} className="text-sm font-medium text-foreground hover:underline">
                          {release.projectName}
                        </Link>
                        <span className="font-mono text-xs tabular-nums text-muted-foreground">{release.version}</span>
                        {release.isPrerelease ? (
                          <Badge tone="accent">
                            <span className="inline-flex items-center gap-1.5">
                              <FlaskConical aria-hidden="true" className="size-3" strokeWidth={1.75} />
                              Pre-release
                            </span>
                          </Badge>
                        ) : null}
                        <time dateTime={release.releasedAt.toISOString()} className="ml-auto font-mono text-2xs tabular-nums text-muted-foreground">
                          {release.releasedAt.toISOString().slice(0, 10)}
                        </time>
                      </div>
                      <p className="mt-2 text-base leading-7 text-muted-foreground">{release.title}</p>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-6 border-t border-border pt-6 text-base leading-7 text-muted-foreground">No public releases have been published yet.</p>
              )}
            </div>
          ) : null}

          {roadmapEnabled ? (
            <div className={releasesEnabled ? "border-t border-border p-6 md:p-8 lg:border-t-0" : "p-6 md:p-8"}>
              <div className="flex items-center justify-between gap-4">
                <h3 className="text-lg font-semibold text-foreground">On the roadmap</h3>
                <Link href="/roadmap" className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
                  Full roadmap
                  <ArrowUpRight aria-hidden="true" className="size-4" />
                </Link>
              </div>
              {roadmap.length > 0 ? (
                <ol className="mt-6 divide-y divide-border border-t border-border">
                  {roadmap.map((item) => (
                    <li key={item.id} className="py-5">
                      <div className="flex flex-wrap items-center gap-3">
                        <RoadmapStatusBadge status={item.status} />
                        <span className="font-mono text-2xs tabular-nums text-muted-foreground">{item.quarterLabel ?? "Unscheduled"}</span>
                      </div>
                      <p className="mt-3 text-base font-medium leading-7 text-foreground">{item.title}</p>
                      <p className="mt-1 text-base leading-7 text-muted-foreground">{item.description}</p>
                      <Link href={"/projects/" + item.projectSlug} className="mt-2 inline-flex min-h-11 items-center text-xs text-muted-foreground hover:text-foreground">
                        {item.projectName}
                      </Link>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-6 border-t border-border pt-6 text-base leading-7 text-muted-foreground">No public roadmap items are available yet.</p>
              )}
            </div>
          ) : null}
        </div>
      </Container>
    </section>
  );
}
