import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Section, SectionHeading, buttonStyles } from "@/components/ui";
import { ProjectCard } from "@/components/project-card";
import { listPublicProjects } from "@/lib/content/projects";
import { getPublicDivisions } from "@/lib/content/studio";

export const dynamic = "force-dynamic";

interface PageProps { params: Promise<{ divisionSlug: string }>; }

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { divisionSlug } = await params;
  const divisions = await getPublicDivisions();
  const division = divisions.find((entry) => entry.slug === divisionSlug);
  return { title: division ? division.name : "Division not found", description: division?.tagline };
}

export default async function DivisionPage({ params }: PageProps) {
  const { divisionSlug } = await params;
  const divisions = await getPublicDivisions();
  const division = divisions.find((entry) => entry.slug === divisionSlug);
  if (!division) notFound();
  const projects = await listPublicProjects({ division: division.slug });
  return (
    <Section className="pt-16">
      <SectionHeading eyebrow="Division" title={division.name} description={division.description} />
      <div className="mt-8">
        <Link href="/projects" className={buttonStyles("secondary", "sm")}>All projects</Link>
      </div>
      <div className="mt-12 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {projects.map((project) => (
          <ProjectCard
            key={project.id}
            slug={project.slug}
            name={project.name}
            tagline={project.tagline}
            status={project.status}
            division={division.shortName}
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
    </Section>
  );
}
