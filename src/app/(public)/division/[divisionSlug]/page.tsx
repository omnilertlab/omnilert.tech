import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Section, SectionHeading, buttonStyles } from "@/components/ui";
import { ProjectLedger } from "@/components/project-ledger";
import { listPublicProjects } from "@/lib/content/projects";
import { getPublicDivisions, getStudioProfile } from "@/lib/content/studio";

export const dynamic = "force-dynamic";

interface PageProps { params: Promise<{ divisionSlug: string }>; }

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { divisionSlug } = await params;
  const studio = await getStudioProfile();
  if (studio.featureFlags.publicSiteEnabled === false) notFound();
  const divisions = await getPublicDivisions();
  const division = divisions.find((entry) => entry.slug === divisionSlug);
  return { title: division ? division.name : "Division not found", description: division?.tagline };
}

export default async function DivisionPage({ params }: PageProps) {
  const { divisionSlug } = await params;
  const studio = await getStudioProfile();
  if (studio.featureFlags.publicSiteEnabled === false) notFound();
  const divisions = await getPublicDivisions();
  const division = divisions.find((entry) => entry.slug === divisionSlug);
  if (!division) notFound();
  const projects = await listPublicProjects({
    division: division.slug,
    docsEnabled: studio.featureFlags.docsEnabled !== false,
    releasesEnabled: studio.featureFlags.releasesEnabled !== false,
  });

  return (
    <Section className="pt-14 md:pt-20">
      <SectionHeading level={1} eyebrow="Public work" title={division.name} description={division.description} />
      <div className="mt-7">
        <Link href="/projects" className={buttonStyles("secondary", "sm")}>All projects</Link>
      </div>
      <div className="mt-12">
        <ProjectLedger projects={projects} />
      </div>
    </Section>
  );
}
