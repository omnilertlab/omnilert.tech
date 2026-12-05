import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Section, SectionHeading, buttonStyles } from "@/components/ui";
import { getStudioProfile } from "@/lib/content/studio";

export async function generateMetadata(): Promise<Metadata> {
  const studio = await getStudioProfile();
  if (studio.featureFlags.publicSiteEnabled === false || studio.featureFlags.docsEnabled === false) notFound();
  return {
    title: "API reference",
    description: "Public and agent-facing endpoints exposed by the studio platform, with their contracts.",
  };
}

const AGENT_SURFACES = [
  { href: "/llms.txt", label: "llms.txt", note: "Discovery document for language models." },
  { href: "/projects.md", label: "projects.md", note: "Every public project as markdown." },
  { href: "/api/openapi.json", label: "OpenAPI 3.1", note: "Machine-readable API contract generated from the live route registry." },
  { href: "/changelog.md", label: "changelog.md", note: "Studio-wide release stream." },
  { href: "/roadmap.md", label: "roadmap.md", note: "Cross-project milestones." },
];

export default async function ApiDocsPage() {
  const studio = await getStudioProfile();
  const flags = studio.featureFlags;
  if (flags.publicSiteEnabled === false || flags.docsEnabled === false) notFound();
  const agentSurfaces = AGENT_SURFACES.filter((surface) =>
    (surface.href !== "/changelog.md" || flags.releasesEnabled !== false)
    && (surface.href !== "/roadmap.md" || flags.roadmapEnabled !== false),
  );
  return (
    <Section className="pt-16">
      <SectionHeading
        level={1}
        eyebrow="Docs"
        title="API reference."
        description="Every endpoint validates its input with zod and is rate limited. Machine-readable surfaces return text/markdown or application/json with nosniff headers."
      />
      <p className="mt-10 text-xs font-medium uppercase tracking-widest text-muted">Agent surfaces</p>
      <ul className="mt-4 divide-y divide-line border-y border-line">
        {agentSurfaces.map((surface) => (
          <li key={surface.href} className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div>
              <Link href={surface.href} className="text-sm font-medium text-ink hover:underline">{surface.label}</Link>
              <p className="mt-1 text-base leading-relaxed text-muted">{surface.note}</p>
            </div>
            <Link href={surface.href} className={buttonStyles("ghost", "sm")}>Open</Link>
          </li>
        ))}
      </ul>
      <p className="mt-10 max-w-prose text-base leading-relaxed text-muted">
        The OpenAPI 3.1 document is generated from the live route registry, keeping the published contract aligned with the implemented API.
      </p>
    </Section>
  );
}
