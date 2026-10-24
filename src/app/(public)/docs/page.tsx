import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Section, SectionHeading } from "@/components/ui";
import { SEED_GUIDES } from "@/lib/seed/guides";

export const metadata: Metadata = {
  title: "Guides",
  description: "Contracts and operating guides for the studio platform: API, security, accessibility, operations.",
};

export default function GuidesPage() {
  return (
    <Section className="pt-16">
      <SectionHeading
        eyebrow="Guides"
        title="How this platform works."
        description="Twelve long-form guides describe the contracts implemented across the API, security, agent surfaces and operations."
      />
      <ul className="mt-12 divide-y divide-line border-y border-line">
        {SEED_GUIDES.map((guide) => (
          <li key={guide.slug} className="py-6">
            <Link href={"/docs/" + guide.slug} className="group grid gap-3 md:grid-cols-12">
              <div className="md:col-span-8">
                <p className="text-lg font-medium text-ink group-hover:underline">{guide.title}</p>
                <p className="mt-1 text-sm leading-6 text-muted">{guide.summary}</p>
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
