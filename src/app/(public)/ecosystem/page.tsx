import type { Metadata } from "next";
import { Section, SectionHeading } from "@/components/ui";
import { EcosystemGraph } from "@/components/ecosystem-graph";
import { getPublicRelationships, listPublicProjects } from "@/lib/content/projects";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Ecosystem",
  description: "How the studio projects depend on and power each other.",
};

export default async function EcosystemPage() {
  const projects = await listPublicProjects();
  const edges = (
    await Promise.all(
      projects.map(async (project) => {
        const relationships = await getPublicRelationships(project.id);
        return relationships.map((relationship) => ({ from: project, to: relationship }));
      }),
    )
  ).flat();
  return (
    <Section className="pt-16">
      <SectionHeading
        level={1}
        eyebrow="Ecosystem"
        title="One portfolio, shared foundations."
        description="Relationship edges are stored in the database, not hard-coded in the page."
      />
      <div className="mt-12">
        <EcosystemGraph
          nodes={projects.map((project) => ({ slug: project.slug, name: project.name }))}
          edges={edges.map(({ from, to }) => ({
            fromSlug: from.slug,
            toSlug: to.slug,
            fromName: from.name,
            toName: to.name,
            kind: to.kind,
            label: to.label ?? to.kind.replace(/_/g, " "),
          }))}
        />
      </div>
    </Section>
  );
}
