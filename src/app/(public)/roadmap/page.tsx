import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Section, SectionHeading } from "@/components/ui";
import { Reveal } from "@/components/reveal";
import { RoadmapStatusBadge } from "@/components/ui/roadmap-status-badge";
import { getPublicRoadmapForProjects, listPublicProjects } from "@/lib/content/projects";
import { getStudioProfile } from "@/lib/content/studio";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const studio = await getStudioProfile();
  if (studio.featureFlags.publicSiteEnabled === false || studio.featureFlags.roadmapEnabled === false) notFound();
  return {
    title: "Roadmap",
    description: "What the studio is building next, aggregated across every public project.",
    alternates: { canonical: "/roadmap", types: { "text/markdown": "/roadmap.md" } },
  };
}

const ORDER = ["in_progress", "planned", "shipped", "paused", "cancelled"];

export default async function RoadmapPage() {
  const studio = await getStudioProfile();
  if (studio.featureFlags.publicSiteEnabled === false || studio.featureFlags.roadmapEnabled === false) notFound();
  const projects = await listPublicProjects();
  const roadmapByProject = await getPublicRoadmapForProjects(projects.map((project) => project.id));
  const items = projects.flatMap((project) => (roadmapByProject.get(project.id) ?? []).map((item) => ({ ...item, project })));
  items.sort((a, b) => {
    const byStatus = ORDER.indexOf(a.status) - ORDER.indexOf(b.status);
    if (byStatus !== 0) return byStatus;
    return b.priority - a.priority;
  });

  return (
    <Section className="pt-16">
      <Reveal>
        <SectionHeading
          level={1}
          eyebrow="Roadmap"
          title="What ships next."
          description="Public milestones across the portfolio. Shipped items link back to their project changelog."
        />
      </Reveal>
      <ol className="mt-12 divide-y divide-line border-y border-line">
        {items.map((item, index) => (
          <Reveal as="li" key={item.id} index={index} className="grid gap-3 py-6 md:grid-cols-12">
            <div className="md:col-span-2">
              <RoadmapStatusBadge status={item.status} />
            </div>
            <div className="md:col-span-7">
              <p className="text-base font-medium text-ink">{item.title}</p>
              <p className="mt-1 text-base leading-7 text-muted">{item.description}</p>
            </div>
            <div className="md:col-span-3 md:text-right">
              <Link href={"/projects/" + item.project.slug} className="ghost-underline text-sm text-ink">
                {item.project.name}
              </Link>
              <p className="mt-1 text-xs text-muted">{item.quarterLabel ?? ""}</p>
            </div>
          </Reveal>
        ))}
      </ol>
    </Section>
  );
}
