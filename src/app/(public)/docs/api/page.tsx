import type { Metadata } from "next";
import Link from "next/link";
import { Section, SectionHeading, buttonStyles } from "@/components/ui";

export const metadata: Metadata = {
  title: "API reference",
  description: "Public and agent-facing endpoints exposed by the studio platform, with their contracts.",
};

const AGENT_SURFACES = [
  { href: "/llms.txt", label: "llms.txt", note: "Discovery document for language models." },
  { href: "/projects.md", label: "projects.md", note: "Every public project as markdown." },
  { href: "/changelog.md", label: "changelog.md", note: "Studio-wide release stream." },
  { href: "/roadmap.md", label: "roadmap.md", note: "Cross-project milestones." },
];

export default function ApiDocsPage() {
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
        {AGENT_SURFACES.map((surface) => (
          <li key={surface.href} className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div>
              <Link href={surface.href} className="text-sm font-medium text-ink hover:underline">{surface.label}</Link>
              <p className="mt-1 text-sm text-muted">{surface.note}</p>
            </div>
            <Link href={surface.href} className={buttonStyles("ghost", "sm")}>Open</Link>
          </li>
        ))}
      </ul>
      <p className="mt-10 max-w-prose text-sm text-muted">
        The interactive OpenAPI 3.1 reference is generated from the route manifest once the API layer lands. This page
        only lists surfaces that exist today; nothing is claimed as available before it is implemented and covered by
        the verification tiers.
      </p>
    </Section>
  );
}
