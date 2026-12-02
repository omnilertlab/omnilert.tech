import Link from "next/link";
import { cn } from "@/lib/utils";
import { CopyButton } from "@/components/ui/copy-button";
import { HealthBadge } from "@/components/ui/health-badge";
import { Sparkline } from "@/components/ui/sparkline";
import { StatusBadge } from "@/components/ui/status-badge";
import { TagList } from "@/components/ui/tag-list";
import { RepoLogo, type RepoLogoProps } from "@/components/ui/repo-logo";

export type BentoSpan = "1x1" | "2x1" | "1x2" | "2x2";

const SPAN_CLASSES: Record<BentoSpan, string> = {
  "1x1": "md:col-span-1 md:row-span-1",
  "2x1": "md:col-span-2 md:row-span-1",
  "1x2": "md:col-span-1 md:row-span-2",
  "2x2": "md:col-span-2 md:row-span-2",
};

export interface LanguageSlice {
  name: string;
  percentage: number;
}

export interface ProjectCardProps {
  slug: string;
  name: string;
  tagline: string;
  status: string;
  division: string;
  stack: string[];
  languages: LanguageSlice[];
  stars: number;
  commits30d: number;
  healthScore: number;
  latestRelease: string | null;
  weeklyCommits: number[];
  logo: RepoLogoProps;
  updatedAtLabel: string;
  accentHex?: string;
  span?: BentoSpan;
  className?: string;
}

export function ProjectCard({
  slug,
  name,
  tagline,
  status,
  division,
  stack,
  languages,
  stars,
  commits30d,
  healthScore,
  latestRelease,
  weeklyCommits,
  logo,
  updatedAtLabel,
  accentHex,
  span = "1x1",
  className,
}: ProjectCardProps) {
  return (
    <article
      className={cn(
        // A grid item defaults to `min-width: auto`, so one wide child (the
        // sparkline, the stack list) silently stretches the track and the whole
        // page scrolls sideways on a phone ([DSN-1]). `min-w-0` makes the card
        // shrink to its track and lets the children wrap or truncate instead.
        "project-card group relative flex min-w-0 flex-col rounded-lg border border-border bg-surface p-5 transition-colors duration-fast ease-out hover:border-border-strong md:p-6",
        SPAN_CLASSES[span],
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <RepoLogo src={logo.src} alt={logo.alt} />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {accentHex ? (
                <svg data-project-accent aria-hidden="true" className="size-3 shrink-0" viewBox="0 0 16 16">
                  <circle cx="8" cy="8" r="5" fill={accentHex} />
                </svg>
              ) : null}
              <p className="truncate font-mono text-micro uppercase text-muted-foreground">{division}</p>
            </div>
            <h3 className="mt-2 truncate text-xl font-semibold tracking-tight text-foreground">
              <Link href={"/projects/" + slug} className="after:absolute after:inset-0 after:rounded-lg">
                {name}
              </Link>
            </h3>
          </div>
        </div>
        <HealthBadge score={healthScore} />
      </div>

      <p className="mt-3 line-clamp-3 text-base leading-6 text-muted-foreground">{tagline}</p>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <StatusBadge status={status} />
        {latestRelease ? (
          <span className="rounded-md border border-border px-2 py-1 font-mono text-2xs tabular-nums text-muted-foreground">{latestRelease}</span>
        ) : null}
      </div>

      <TagList tags={stack} className="mt-4" />

      {languages.length > 0 ? (
        <div className="mt-4">
          <div className="flex h-1.5 overflow-hidden rounded bg-line" role="img" aria-label="Language distribution">
            {/* One SVG with cumulative rects instead of per-segment inline styles:
                the document CSP ([AUD-SEC-2]) forbids style attributes, and the
                track's rounded clipping keeps the visual identical. Each rect
                carries an SVG <title> so the per-language tooltip survives. */}
            <svg aria-hidden="true" className="block h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
              {languages.map((language, index) => {
                const fills = ["fill-ink", "fill-accent", "fill-muted"] as const;
                const previous = languages.slice(0, index).reduce((sum, entry) => sum + entry.percentage, 0);
                return (
                  <g key={language.name}>
                    <title>{language.name + " " + language.percentage + "%"}</title>
                    <rect
                      x={previous + "%"}
                      width={language.percentage + "%"}
                      height="100%"
                      className={fills[index % 3]}
                    />
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      ) : null}

      {/* `flex-wrap` + `min-w-0`: at a narrow card a 128px sparkline beside two
          stat pairs cannot fit on one line, and without wrapping the row pushed the
          page sideways instead of stacking ([DSN-1], [PUB-1]). */}
      <div className="project-card-telemetry mt-6 flex flex-wrap items-end justify-between gap-4 border-t border-border pt-4">
        <dl className="flex min-w-0 flex-wrap gap-4 text-xs tabular-nums text-muted-foreground">
          <div>
            <dt className="sr-only">Stars</dt>
            <dd>{stars.toLocaleString("en-US")} stars</dd>
          </div>
          <div>
            <dt className="sr-only">Commits in the last 30 days</dt>
            <dd>{commits30d} commits / 30d</dd>
          </div>
        </dl>
        <div className="min-w-0 shrink-0 text-foreground">
          <Sparkline values={weeklyCommits} label={"12-week commit trend for " + name} />
        </div>
      </div>

      <div className="mt-3 flex min-w-0 items-center justify-between gap-3">
        <p className="min-w-0 text-xs text-muted-foreground">Updated {updatedAtLabel}</p>
        <CopyButton
          value={"/projects/" + slug + ".md"}
          label="Copy .md"
          ariaLabel={"Copy .md URL for " + name}
          copiedAriaLabel={"Copied .md URL for " + name}
          className="relative z-10 shrink-0"
        />
      </div>
    </article>
  );
}
