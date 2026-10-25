import type { Metadata } from "next";
import { Section, SectionHeading } from "@/components/ui";
import { listPublicProjects } from "@/lib/content/projects";
import { getPublicDivisions } from "@/lib/content/studio";
import type { ExplorerProject, ExplorerSelection } from "@/lib/tools/stack-explorer";
import { StackExplorer } from "./explorer";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Stack explorer",
  description: "Compute live portfolio sub-aggregates, health breakdowns and percentile rankings from the studio database.",
};

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function asList(value: string | string[] | undefined): string[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

/**
 * The previous version of this page did nothing the brief asked for: it ranked
 * three raw metrics client-side and ignored languages, categories and divisions
 * ([PUB-12], [AUD-DAT-11]). It now reads the same content layer as `/projects`,
 * computes sub-aggregates from it, and accepts the filters through the query
 * string so the no-JS form submission renders the identical calculation.
 */
export default async function StackExplorerPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const [projects, divisions] = await Promise.all([listPublicProjects(), getPublicDivisions()]);
  const divisionNameById = new Map(divisions.map((division) => [division.id, division]));
  const divisionSlugById = new Map(divisions.map((division) => [division.id, division.slug]));

  const rows: ExplorerProject[] = projects.map((project) => ({
    slug: project.slug,
    name: project.name,
    tagline: project.tagline,
    status: project.status,
    divisionSlug: project.divisionId === null ? "" : divisionSlugById.get(project.divisionId) ?? "",
    divisionName: project.divisionId === null ? "Unassigned" : divisionNameById.get(project.divisionId)?.name ?? "Unassigned",
    stack: project.stack,
    languages: project.languages.map((language) => ({ name: language.name, percentage: language.percentage })),
    tags: project.tags,
    stars: project.stars,
    forks: project.forks,
    openIssues: project.openIssues,
    commits30d: project.commits30d,
    uptime90dPct: project.uptime90dPct,
    docsCount: project.docsCount,
    releasesCount: project.releasesCount,
    hasArchitecture: project.architecture.nodes.length > 0,
    healthScore: project.healthScore,
    healthGrade: project.healthGrade,
  }));

  const initialSelection: ExplorerSelection = {
    languages: asList(params.language),
    divisions: asList(params.division),
    statuses: asList(params.status),
    query: typeof params.q === "string" ? params.q : "",
  };

  return (
    <Section className="pt-16">
      <SectionHeading
        level={1}
        eyebrow="Tools"
        title="Stack explorer."
        description="Select languages, divisions and statuses to compute live sub-aggregates, health score breakdowns and percentile rankings from the studio database."
      />
      <StackExplorer projects={rows} initialSelection={initialSelection} />
    </Section>
  );
}