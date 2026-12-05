import type { Metadata } from "next";
import type { CSSProperties } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Reveal } from "@/components/reveal";
import { buttonStyles } from "@/components/ui/button";
import { Container, Section } from "@/components/ui/section";
import { getStudioProfile } from "@/lib/content/studio";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const studio = await getStudioProfile();
  if (studio.featureFlags.publicSiteEnabled === false) notFound();
  return {
    title: "About " + studio.founderName,
    description: studio.founderBio,
  };
}

const PRINCIPLES = [
  {
    title: "Make the interface legible",
    detail: "Clear hierarchy, keyboard access and honest states matter as much as the visual system.",
  },
  {
    title: "Keep the data model durable",
    detail: "Published work, revisions and source metadata should remain understandable as the platform changes.",
  },
  {
    title: "Document decisions beside the code",
    detail: "Architecture notes, API references and changelogs explain how a system works and what changed.",
  },
  {
    title: "Test the failure paths",
    detail: "Validation, privacy boundaries, empty states and degraded behavior are part of the product.",
  },
];

export default async function AboutPage() {
  const studio = await getStudioProfile();
  if (studio.featureFlags.publicSiteEnabled === false) notFound();
  const docsEnabled = studio.featureFlags.docsEnabled !== false;

  return (
    <>
      <Section className="border-b border-border pt-14 md:pt-20">
        <div className="grid gap-10 md:grid-cols-12">
          <div className="min-w-0 md:col-span-8">
            <p className="text-sm font-medium text-muted-foreground">{studio.founderRole}</p>
            <h1
              className="hero-fade mt-5 text-balance text-display-sm font-semibold text-foreground"
              style={{ "--hero-dur": "500ms" } as CSSProperties}
            >
              {studio.founderName}
            </h1>
          </div>
          <div className="min-w-0 md:col-span-4">
            <p className="text-lg leading-8 text-muted-foreground">{studio.founderBio}</p>
            <a
              href={studio.founderProfileUrl}
              target="_blank"
              rel="noreferrer noopener"
              className={buttonStyles("ghost", "md", "mt-7")}
            >
              GitHub profile
            </a>
          </div>
        </div>
      </Section>

      <Section>
        <div className="grid gap-10 md:grid-cols-12">
          <div className="md:col-span-4">
            <h2 className="text-heading-sm font-semibold tracking-tight text-foreground">How I work</h2>
            <p className="mt-4 max-w-prose text-base leading-7 text-muted-foreground">
              {studio.founderName} founded {studio.studioName} as a single-founder engineering workspace for building and documenting software in the open.
            </p>
          </div>
          <div className="border-t border-border md:col-span-8">
            {PRINCIPLES.map((principle, index) => (
              <Reveal as="article" key={principle.title} index={index} className="grid gap-3 border-b border-border py-7 sm:grid-cols-2 sm:gap-8">
                <h3 className="text-lg font-semibold text-foreground">{principle.title}</h3>
                <p className="text-base leading-7 text-muted-foreground">{principle.detail}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </Section>

      <section className="border-y border-border">
        <Container className="py-14 md:py-20">
          <Reveal>
            <div className="grid gap-8 md:grid-cols-12 md:items-end">
              <div className="md:col-span-7">
                <h2 className="text-heading-sm font-semibold tracking-tight text-foreground">Follow the engineering record</h2>
                <p className="mt-4 max-w-prose text-base leading-7 text-muted-foreground">
                  Public projects and their engineering records are the useful evidence of the work. Unsupported metrics are not used as a substitute for it.
                </p>
              </div>
              <div className="flex flex-wrap gap-3 md:col-span-5 md:justify-end">
                <Link href="/projects" className={buttonStyles("primary")}>View projects</Link>
                {docsEnabled ? <Link href="/docs" className={buttonStyles("secondary")}>Read the docs</Link> : null}
              </div>
            </div>
          </Reveal>
        </Container>
      </section>
    </>
  );
}
