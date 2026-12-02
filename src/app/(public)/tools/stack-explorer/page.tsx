import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Section, SectionHeading } from "@/components/ui";
import { listPublicProjects } from "@/lib/content/projects";
import { getPublicDivisions, getStudioProfile } from "@/lib/content/studio";
import type { ExplorerProject, ExplorerSelection } from "@/lib/tools/stack-explorer";
import { StackExplorer } from "./explorer";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const studio = await getStudioProfile();
  if (studio.featureFlags.publicSiteEnabled === false) notFound();
  return {
    title: "Stack explorer",
    description: "Explore technologies, divisions and architecture records across published projects.",
  };
}

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function asList(value: string | string[] | undefined): string[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

/**
 * Filters are encoded in the query string so the server-rendered, no-JS form
 * and the interactive client view calculate the same selection.
 */
export default async function StackExplorerPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const studio = await getStudioProfile();
  if (studio.featureFlags.publicSiteEnabled === false) notFound();
  const docsEnabled = studio.featureFlags.docsEnabled !== false;
  const releasesEnabled = studio.featureFlags.releasesEnabled !== false;
  const [projects, divisions] = await Promise.all([
    listPublicProjects({ docsEnabled, releasesEnabled, excludeDemo: true }),
    getPublicDivisions(),
  ]);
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
    ...(docsEnabled ? { docsCount: project.docsCount } : {}),
    ...(releasesEnabled ? { releasesCount: project.releasesCount } : {}),
    hasArchitecture: project.architecture.nodes.length > 0,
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
        description="Filter published projects by language, division and status, then inspect their stack and recorded architecture."
      />
      <StackExplorer projects={rows} initialSelection={initialSelection} />
    </Section>
  );
}