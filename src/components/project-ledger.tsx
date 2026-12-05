import Link from "next/link";
import { Reveal } from "@/components/reveal";
import { StatusBadge } from "@/components/ui/status-badge";

export interface LedgerProject {
  readonly slug: string;
  readonly name: string;
  readonly tagline: string;
  readonly status: string;
  readonly stack: readonly string[];
  readonly contentOrigin: "manual" | "github" | "demo";
  readonly githubSyncedAt: Date | null;
  readonly links: ReadonlyArray<{
    readonly label: string;
    readonly href: string;
    readonly kind?: string | undefined;
  }>;
}

export interface ProjectLedgerProps {
  readonly projects: readonly LedgerProject[];
}

const syncDateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export function ProjectLedger({ projects }: ProjectLedgerProps) {
  if (projects.length === 0) {
    return (
      <p className="border-y border-border py-8 text-base leading-7 text-muted-foreground">
        No public work is published yet. Source-backed drafts stay private until they are reviewed.
      </p>
    );
  }

  return (
    <div data-testid="project-ledger" className="border-t border-border">
      {projects.map((project, index) => {
        const repository = project.links.find((link) => link.kind === "repo" || link.kind === "repository");
        const synced = project.contentOrigin === "github" ? project.githubSyncedAt : null;
        const provenance = synced
          ? "GitHub source synced " + syncDateFormat.format(synced)
          : repository
            ? "Source available"
            : "Published project";

        return (
          <article
            key={project.slug}
            data-project-slug={project.slug}
            className="project-ledger-row border-b border-border py-8 md:py-10"
          >
            <Reveal className="grid gap-5 md:grid-cols-12 md:gap-8" index={index}>
              <div className="min-w-0 md:col-span-5">
                <p className="font-mono text-xs tabular-nums text-graphite-text">{String(index + 1).padStart(2, "0")}</p>
                <p className="mt-2 text-sm text-muted-foreground">{provenance}</p>
                <h3 className="project-ledger-row-name mt-2 text-heading-sm font-semibold tracking-tight text-foreground">
                  <Link href={"/projects/" + project.slug} className="ghost-underline">
                    {project.name}
                  </Link>
                </h3>
              </div>
              <div className="min-w-0 md:col-span-5">
                <p className="max-w-prose text-base leading-7 text-muted-foreground">{project.tagline}</p>
                {project.stack.length > 0 ? (
                  <p className="mt-4 text-base leading-6 text-muted-foreground">
                    {project.stack.slice(0, 5).join(" / ")}
                  </p>
                ) : null}
              </div>
              <div className="flex min-w-0 flex-col items-start gap-4 md:col-span-2">
                <StatusBadge status={project.status} />
                {project.contentOrigin === "demo" ? null : repository ? (
                  <a
                    href={repository.href}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="ghost-underline inline-flex min-h-11 items-center text-sm font-medium text-foreground"
                  >
                    View source
                  </a>
                ) : (
                  <Link
                    href={"/projects/" + project.slug + ".md"}
                    className="ghost-underline inline-flex min-h-11 items-center text-sm font-medium text-foreground"
                  >
                    Markdown
                  </Link>
                )}
              </div>
            </Reveal>
          </article>
        );
      })}
    </div>
  );
}
