import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Section, SectionHeading, buttonStyles } from "@/components/ui";
import { listPublicGuides } from "@/lib/content/guides";
import { getStudioProfile } from "@/lib/content/studio";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const studio = await getStudioProfile();
  if (studio.featureFlags.publicSiteEnabled === false || studio.featureFlags.docsEnabled === false) notFound();
  return {
    title: "Docs",
    description: "Contracts and operating guides for the studio platform: API, security, accessibility, operations.",
  };
}

export default async function DocsPage() {
  const studio = await getStudioProfile();
  if (studio.featureFlags.publicSiteEnabled === false || studio.featureFlags.docsEnabled === false) notFound();
  const guides = await listPublicGuides();
  return (
    <Section className="pt-16">
      <SectionHeading
        level={1}
        eyebrow="Docs"
        title="How this platform works."
        description="Long-form guides describing the contracts implemented across the API, security, agent surfaces and operations."
      />
      <div className="mt-8">
        <Link href="/docs/api" className={buttonStyles("secondary", "sm")}>API reference</Link>
      </div>
      <ul className="mt-12 divide-y divide-line border-y border-line">
        {guides.map((guide) => (
          <li key={guide.slug} className="py-6">
            <Link href={"/docs/" + guide.slug} className="group grid gap-3 md:grid-cols-12">
              <div className="md:col-span-8">
                <p className="text-lg font-medium text-ink group-hover:underline">{guide.title}</p>
                <p className="mt-1 text-base leading-7 text-muted">{guide.summary}</p>
              </div>
              <div className="md:col-span-4 md:text-right">
                <Badge tone="neutral">{guide.section}</Badge>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}
