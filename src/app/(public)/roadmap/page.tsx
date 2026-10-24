import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Section, SectionHeading } from "@/components/ui";
import { getPublicRoadmap, listPublicProjects } from "@/lib/content/projects";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Roadmap",
  description: "What the studio is building next, aggregated across every public project.",
  alternates: { canonical: "/roadmap", types: { "text/markdown": "/roadmap.md" } },
};

const ORDER = ["in_progress", "planned", "shipped", "paused", "cancelled"];

export default async function RoadmapPage() {
  const projects = await listPublicProjects();
  const items = (
    await Promise.all(
      projects.map(async (project) => {
        const roadmap = await getPublicRoadmap(project.id);
        return roadmap.map((item) => ({ ...item, project }));
      }),
    )
  ).flat();
  items.sort((a, b) => {
    const byStatus = ORDER.indexOf(a.status) - ORDER.indexOf(b.status);
    if (byStatus !== 0) return byStatus;
    return b.priority - a.priority;
  });

  return (
    <Section className="pt-16">
      <SectionHeading
        level={1}
        eyebrow="Roadmap"
        title="What ships next."
        description="Public milestones across the portfolio. Shipped items link back to their project changelog."
      />
      <ol className="mt-12 divide-y divide-line border-y border-line">
        {items.map((item) => (
          <li key={item.id} className="grid gap-3 py-6 md:grid-cols-12">
            <div className="md:col-span-2">
              <Badge tone={item.status === "shipped" ? "success" : item.status === "in_progress" ? "accent" : "neutral"}>
                {item.status.replace("_", " ")}
              </Badge>
            </div>
            <div className="md:col-span-7">
              <p className="text-base font-medium text-ink">{item.title}</p>
              <p className="mt-1 text-sm leading-6 text-muted">{item.description}</p>
            </div>
            <div className="md:col-span-3 md:text-right">
              <Link href={"/projects/" + item.project.slug} className="text-sm text-ink hover:underline">
                {item.project.name}
              </Link>
              <p className="mt-1 text-xs text-muted">{item.quarterLabel ?? ""}</p>
            </div>
          </li>
        ))}
      </ol>
    </Section>
  );
}
