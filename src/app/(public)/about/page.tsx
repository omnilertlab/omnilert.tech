import type { Metadata } from "next";
import Link from "next/link";
import { Metric, MetricGrid, Section, SectionHeading, buttonStyles } from "@/components/ui";
import { getPublicDivisions, getStudioProfile } from "@/lib/content/studio";
import { listPublicProjects } from "@/lib/content/projects";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Studio",
  description: "An independent software studio working on developer infrastructure, applied AI and autonomous web products.",
};

export default async function AboutPage() {
  const [studio, divisions, projects] = await Promise.all([getStudioProfile(), getPublicDivisions(), listPublicProjects()]);
  return (
    <>
      <Section className="pt-16">
        <SectionHeading level={1} eyebrow="Studio" title={studio.tagline} description={studio.heroSubheadline} />
        <MetricGrid className="mt-12">
          <Metric label="Public projects" value={String(projects.length)} />
          <Metric label="Divisions" value={String(divisions.length)} />
          <Metric label="Founded" value="2021" />
          <Metric label="Model" value="Independent" />
        </MetricGrid>
      </Section>

      <Section className="border-y border-line bg-surface">
        <div className="grid gap-12 md:grid-cols-12">
          <div className="md:col-span-4">
            <SectionHeading eyebrow="Approach" title="Small studio, deep systems." />
          </div>
          <div className="md:col-span-8">
            <p className="text-lg leading-8 text-muted">
              We build software that has to survive real traffic, real operators and real audits. That means
              boring infrastructure choices, explicit contracts, documentation written alongside the code, and
              telemetry that tells the truth.
            </p>
            <p className="mt-4 text-lg leading-8 text-muted">
              The studio runs on its own platform: a public hub and an admin control center generated from one
              database. Publishing a project, a release or a documentation page is an operator action, not a
              deployment.
            </p>
            <div className="mt-8">
              <Link href="/projects" className={buttonStyles("secondary", "sm")}>See the portfolio</Link>
            </div>
          </div>
        </div>
      </Section>

      <Section>
        <SectionHeading eyebrow="Divisions" title="Four practices, one operating standard." />
        <div className="mt-10 grid gap-8 md:grid-cols-2">
          {divisions.map((division) => (
            <div key={division.id} className="border-t border-line pt-4">
              <h3 className="text-lg font-semibold text-ink">{division.name}</h3>
              <p className="mt-2 text-sm leading-6 text-muted">{division.description}</p>
            </div>
          ))}
        </div>
      </Section>
    </>
  );
}
