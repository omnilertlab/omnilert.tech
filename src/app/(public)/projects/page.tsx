import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState, Section, SectionHeading, buttonStyles } from "@/components/ui";
import { ProjectDirectory } from "@/components/project-directory";
import { Reveal } from "@/components/reveal";
import { CompareMatrix } from "@/components/compare-matrix";
import { cn } from "@/lib/utils";
import { listPublicProjects, type ProjectFilters } from "@/lib/content/projects";
import { getPublicDivisions, getStudioProfile } from "@/lib/content/studio";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const studio = await getStudioProfile();
  if (studio.featureFlags.publicSiteEnabled === false) notFound();
  const sections = [
    studio.featureFlags.docsEnabled !== false ? "documentation" : null,
    studio.featureFlags.releasesEnabled !== false ? "release records" : null,
  ].filter((section): section is string => section !== null);
  return {
    title: "Projects",
    description: `Public software projects by ${studio.founderName}, with source links${sections.length > 0 ? ", " + sections.join(" and ") : ""}.`,
    alternates: { canonical: "/projects", types: { "text/markdown": "/projects.md" } },
  };
}

interface PageProps {
  searchParams: Promise<{ division?: string; tag?: string; status?: string; q?: string }>;
}

export default async function ProjectsPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const studio = await getStudioProfile();
  if (studio.featureFlags.publicSiteEnabled === false) notFound();
  const docsEnabled = studio.featureFlags.docsEnabled !== false;
  const releasesEnabled = studio.featureFlags.releasesEnabled !== false;
  const filters: ProjectFilters = {
    division: params.division,
    tag: params.tag,
    status: params.status,
    query: params.q,
    docsEnabled,
    releasesEnabled,
  };
  const [projects, divisions] = await Promise.all([listPublicProjects(filters), getPublicDivisions()]);
  const activeDivision = divisions.find((division) => division.slug === params.division);

  return (
    <Section className="pt-14 md:pt-20">
      <Reveal>
        <SectionHeading
          level={1}
          eyebrow="Public work"
          title={activeDivision ? activeDivision.name : "Projects"}
          description={activeDivision?.description ?? "A source-led record of public projects and the engineering evidence attached to them."}
        />
      </Reveal>

      <div className="mt-10 grid gap-4 border border-border-strong p-6 md:grid-cols-2 md:p-8">
        <div>
          <p className="text-sm font-medium uppercase tracking-widest text-accent">Current flagships</p>
          <p className="mt-3 text-base leading-7 text-muted-foreground">mcp-doctor, Rattle by Example, mcp-lock, Edge APIs and Camber are the live bench. The index below is the wider record.</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <a href="https://mcp-doctor.omnilert.tech" rel="noreferrer" className="ghost-underline inline-flex min-h-11 items-center font-medium">Try mcp-doctor</a>
          <a href="https://rattle.omnilert.tech" rel="noreferrer" className="ghost-underline inline-flex min-h-11 items-center font-medium">Rattle guide</a>
          <a href="https://github.com/omnilertlab/mcp-lock" rel="noreferrer" className="ghost-underline inline-flex min-h-11 items-center font-medium">mcp-lock</a>
          <a href="https://camber.omnilert.tech" rel="noreferrer" className="ghost-underline inline-flex min-h-11 items-center font-medium">Camber</a>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
        <span className="text-muted-foreground">Export:</span>
        <a href="/projects.csv" className="ghost-underline inline-flex min-h-11 items-center text-muted-foreground hover:text-foreground" download>CSV</a>
        <a href="/projects.json" className="ghost-underline inline-flex min-h-11 items-center text-muted-foreground hover:text-foreground" download>JSON</a>
        <a href="/projects.md" className="ghost-underline inline-flex min-h-11 items-center text-muted-foreground hover:text-foreground">Markdown</a>
      </div>

      <nav aria-label="Filter by division" className="mt-8 flex flex-wrap gap-2">
        <Link
          href="/projects"
          className={cn(
            "inline-flex min-h-11 items-center rounded-full border px-4 text-sm transition-colors duration-200 ease-micro",
            params.division ? "border-border text-muted-foreground hover:text-foreground" : "border-frost bg-frost text-void",
          )}
        >
          All
        </Link>
        {divisions.map((division) => (
          <Link
            key={division.id}
            href={"/projects?division=" + division.slug}
            className={cn(
              "inline-flex min-h-11 items-center rounded-full border px-4 text-sm transition-colors duration-200 ease-micro",
              params.division === division.slug
                ? "border-frost bg-frost text-void"
                : "border-border text-muted-foreground hover:text-foreground",
            )}
          >
            {division.shortName}
          </Link>
        ))}
      </nav>

      {projects.length === 0 ? (
        <EmptyState
          className="mt-8"
          title="No projects match this filter"
          description="Clear the filters or browse every division to see the full public record."
          action={<Link href="/projects" className={buttonStyles("secondary", "sm")}>Clear filters</Link>}
        />
      ) : (
        <ProjectDirectory
          projects={projects.filter((project) => project.contentOrigin !== "demo").map((project) => ({
            slug: project.slug,
            name: project.name,
            tagline: project.tagline,
            status: project.status,
            division: divisions.find((division) => division.id === project.divisionId)?.shortName ?? "General",
            contentOrigin: project.contentOrigin,
            githubSyncedAt: project.githubSyncedAt,
            repositoryHref: project.links.find((link) => link.kind === "repo" || link.kind === "repository")?.href ?? null,
            ...(docsEnabled && projects.some((entry) => entry.docsCount > 0) ? { docsCount: project.docsCount } : {}),
            ...(releasesEnabled && projects.some((entry) => entry.releasesCount > 0) ? { releasesCount: project.releasesCount } : {}),
            stack: project.stack,
            languages: project.languages.map((language) => language.name),
          }))}
        />
      )}

      <CompareMatrix
        projects={projects.filter((project) => project.contentOrigin !== "demo").map((project) => ({
          slug: project.slug,
          name: project.name,
          status: project.status,
          contentOrigin: project.contentOrigin,
          githubSyncedAt: project.githubSyncedAt,
          repositoryHref: project.links.find((link) => link.kind === "repo" || link.kind === "repository")?.href ?? null,
          ...(docsEnabled && projects.some((entry) => entry.docsCount > 0) ? { docsCount: project.docsCount } : {}),
          ...(releasesEnabled && projects.some((entry) => entry.releasesCount > 0) ? { releasesCount: project.releasesCount } : {}),
          stack: project.stack,
          languages: project.languages.map((language) => language.name),
        }))}
      />
    </Section>
  );
}
