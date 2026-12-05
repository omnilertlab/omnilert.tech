import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Section, SectionHeading } from "@/components/ui";
import { Reveal } from "@/components/reveal";
import { ScrollProgress } from "@/components/scroll-progress";
import { getPublicChangelog } from "@/lib/content/projects";
import { getStudioProfile } from "@/lib/content/studio";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const studio = await getStudioProfile();
  if (studio.featureFlags.publicSiteEnabled === false || studio.featureFlags.releasesEnabled === false) notFound();
  return {
    title: "Changelog",
    description: "Every release across the studio portfolio, newest first.",
    alternates: { canonical: "/changelog", types: { "text/markdown": "/changelog.md" } },
  };
}

export default async function ChangelogPage() {
  const studio = await getStudioProfile();
  if (studio.featureFlags.publicSiteEnabled === false || studio.featureFlags.releasesEnabled === false) notFound();
  const entries = await getPublicChangelog(40);
  return (
    <>
      <ScrollProgress />
      <Section className="pt-16">
      <Reveal>
        <SectionHeading
          level={1}
          eyebrow="Changelog"
          title="Shipping log."
          description="A single stream of every published release across the portfolio."
        />
      </Reveal>
      <ol className="mt-12 space-y-10">
        {entries.map((entry, index) => (
          <Reveal as="li" key={entry.id} index={index} className="border-t border-line pt-6">
            <div className="flex flex-wrap items-center gap-3">
              <Link href={"/projects/" + entry.projectSlug} className="text-sm font-medium text-ink hover:underline">
                {entry.projectName}
              </Link>
              <span className="font-mono text-sm text-ink">{entry.version}</span>
              <span className="text-sm text-muted">{entry.title}</span>
              {entry.isPrerelease ? <Badge tone="accent">Pre-release</Badge> : null}
              <time className="ml-auto text-xs text-muted" dateTime={entry.releasedAt.toISOString()}>
                {entry.releasedAt.toISOString().slice(0, 10)}
              </time>
            </div>
            {entry.added.length > 0 ? (
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted">
                {entry.added.slice(0, 4).map((item) => <li key={item}>{item}</li>)}
              </ul>
            ) : null}
          </Reveal>
        ))}
      </ol>
    </Section>
    </>
  );
}
