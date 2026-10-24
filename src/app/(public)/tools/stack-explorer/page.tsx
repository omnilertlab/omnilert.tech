import type { Metadata } from "next";
import { Section, SectionHeading } from "@/components/ui";
import { listPublicProjects } from "@/lib/content/projects";
import { StackExplorer } from "./explorer";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Stack explorer",
  description: "Compare the portfolio by stack, language footprint and engineering health.",
};

export default async function StackExplorerPage() {
  const projects = await listPublicProjects();
  return (
    <Section className="pt-16">
      <SectionHeading
        level={1}
        eyebrow="Tools"
        title="Stack explorer."
        description="A client-side view over the same public project data. Filter by stack, rank by metric."
      />
      <StackExplorer
        projects={projects.map((project) => ({
          slug: project.slug,
          name: project.name,
          stack: project.stack,
          languages: project.languages,
          stars: project.stars,
          commits30d: project.commits30d,
          healthScore: project.healthScore,
        }))}
      />
    </Section>
  );
}
