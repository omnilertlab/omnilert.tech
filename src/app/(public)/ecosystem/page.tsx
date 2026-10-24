import type { Metadata } from "next";
import Link from "next/link";
import { Section, SectionHeading } from "@/components/ui";
import { getPublicRelationships, listPublicProjects } from "@/lib/content/projects";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Ecosystem",
  description: "How the studio projects depend on and power each other.",
};

export default async function EcosystemPage() {
  const projects = await listPublicProjects();
  const byId = new Map(projects.map((project) => [project.id, project]));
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
        eyebrow="Ecosystem"
        title="One portfolio, shared foundations."
        description="Relationship edges are stored in the database, not hard-coded in the page."
      />
      <div className="mt-12 overflow-x-auto rounded border border-line">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">Project relationships</caption>
          <thead className="bg-surface text-left">
            <tr>
              <th scope="col" className="border-b border-line px-4 py-3 font-medium text-ink">Project</th>
              <th scope="col" className="border-b border-line px-4 py-3 font-medium text-ink">Relationship</th>
              <th scope="col" className="border-b border-line px-4 py-3 font-medium text-ink">Related project</th>
            </tr>
          </thead>
          <tbody>
            {edges.map(({ from, to }) => (
              <tr key={from.id + to.slug + to.kind}>
                <th scope="row" className="border-b border-line px-4 py-3 text-left font-normal text-ink">
                  <Link href={"/projects/" + from.slug} className="hover:underline">{from.name}</Link>
                </th>
                <td className="border-b border-line px-4 py-3 text-muted">{to.label ?? to.kind.replace(/_/g, " ")}</td>
                <td className="border-b border-line px-4 py-3 text-muted">
                  <Link href={"/projects/" + to.slug} className="hover:text-ink hover:underline">
                    {byId.get(from.id) ? to.name : to.name}
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}
