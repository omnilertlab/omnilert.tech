import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, Section, SectionHeading, buttonStyles } from "@/components/ui";
import { ProjectCard } from "@/components/project-card";
import { CompareMatrix } from "@/components/compare-matrix";
import { listPublicProjects, type ProjectFilters } from "@/lib/content/projects";
import { getPublicDivisions } from "@/lib/content/studio";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Projects",
  description: "Every public project shipped by the studio: live systems, documentation, releases and telemetry.",
  alternates: { canonical: "/projects", types: { "text/markdown": "/projects.md" } },
};

interface PageProps {
  searchParams: Promise<{ division?: string; tag?: string; status?: string; q?: string }>;
}

export default async function ProjectsPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const filters: ProjectFilters = {
    division: params.division,
    tag: params.tag,
    status: params.status,
    query: params.q,
  };
  const [projects, divisions] = await Promise.all([listPublicProjects(filters), getPublicDivisions()]);
  const activeDivision = divisions.find((division) => division.slug === params.division);

  return (
    <Section className="pt-16">
      <SectionHeading
        level={1}
        eyebrow="Portfolio"
        title={activeDivision ? activeDivision.name : "Projects"}
        description={activeDivision?.description ?? "Eight public projects and one private draft, all generated from the studio database."}
      />

      <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
        <span className="text-muted">Export:</span>
        <a href="/projects.csv" className="text-accent underline-offset-4 hover:underline" download>CSV</a>
        <a href="/projects.json" className="text-accent underline-offset-4 hover:underline" download>JSON</a>
        <a href="/projects.md" className="text-accent underline-offset-4 hover:underline">Markdown</a>
      </div>

      <nav aria-label="Filter by division" className="mt-8 flex flex-wrap gap-2">
        <Link href="/projects" className={buttonStyles(params.division ? "ghost" : "secondary", "sm")}>
          All
        </Link>
        {divisions.map((division) => (
          <Link
            key={division.id}
            href={"/projects?division=" + division.slug}
            className={buttonStyles(params.division === division.slug ? "secondary" : "ghost", "sm")}
          >
            {division.shortName}
          </Link>
        ))}
      </nav>

      <p className="mt-8 text-xs font-medium uppercase tracking-widest text-muted">
        {projects.length} project{projects.length === 1 ? "" : "s"}
      </p>

      {projects.length === 0 ? (
        <EmptyState
          className="mt-8"
          title="No projects match this filter"
          description="Clear the filters or browse every division to see the full portfolio."
          action={<Link href="/projects" className={buttonStyles("secondary", "sm")}>Clear filters</Link>}
        />
      ) : (
        <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((project) => (
            <ProjectCard
              key={project.id}
              slug={project.slug}
              name={project.name}
              tagline={project.tagline}
              status={project.status}
              division={divisions.find((division) => division.id === project.divisionId)?.shortName ?? "Studio"}
              stack={project.stack}
              languages={project.languages}
              stars={project.stars}
              commits30d={project.commits30d}
              healthScore={project.healthScore}
              latestRelease={project.latestRelease?.version ?? null}
              weeklyCommits={project.weeklyCommits}
              updatedAt={project.updatedAt}
            />
          ))}
        </div>
      )}

      <CompareMatrix
        projects={projects.map((project) => ({
          slug: project.slug,
          name: project.name,
          status: project.status,
          stars: project.stars,
          commits30d: project.commits30d,
          healthScore: project.healthScore,
          docsCount: project.docsCount,
          releasesCount: project.releasesCount,
          languages: project.languages.map((language) => language.name),
        }))}
      />
    </Section>
  );
}
