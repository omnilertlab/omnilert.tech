import { Fragment } from "react";
import Link from "next/link";
import { ProjectLedger } from "@/components/project-ledger";
import { ReleaseRoadmap, type RoadmapPreview } from "@/components/release-roadmap";
import { Reveal } from "@/components/reveal";
import { buttonStyles } from "@/components/ui/button";
import { Container } from "@/components/ui/section";
import { getPublicChangelog, getPublicRoadmapForProjects, listPublicProjects } from "@/lib/content/projects";
import { getStudioProfile } from "@/lib/content/studio";

export const dynamic = "force-dynamic";

const ROADMAP_ORDER = ["in_progress", "planned", "shipped", "paused", "cancelled"];

export default async function HomePage() {
  const studio = await getStudioProfile();
  const flags = studio.featureFlags;
  const docsEnabled = flags.docsEnabled !== false;
  const releasesEnabled = flags.releasesEnabled !== false;
  const roadmapEnabled = flags.roadmapEnabled !== false;
  const [projects, releases] = await Promise.all([
    listPublicProjects({ docsEnabled, releasesEnabled }),
    releasesEnabled ? getPublicChangelog(3) : Promise.resolve([]),
  ]);
  const roadmapByProject = roadmapEnabled
    ? await getPublicRoadmapForProjects(projects.map((project) => project.id))
    : null;
  const roadmap = projects
    .flatMap((project) => (roadmapByProject?.get(project.id) ?? []).map((item) => ({ ...item, project })))
    .sort((a, b) => {
      const byStatus = ROADMAP_ORDER.indexOf(a.status) - ROADMAP_ORDER.indexOf(b.status);
      return byStatus !== 0 ? byStatus : b.priority - a.priority;
    });
  const activeRoadmap = roadmap.filter((item) => item.status !== "shipped" && item.status !== "cancelled");
  const roadmapPreview: RoadmapPreview[] = (activeRoadmap.length > 0 ? activeRoadmap : roadmap).slice(0, 3).map((item) => ({
    id: item.id,
    projectSlug: item.project.slug,
    projectName: item.project.name,
    title: item.title,
    description: item.description,
    status: item.status,
    quarterLabel: item.quarterLabel,
  }));
  const inspectionLinks = [
    { title: "Documentation", detail: "Architecture, APIs and implementation notes.", href: "/docs", enabled: docsEnabled },
    { title: "Changelog", detail: "Published changes, fixes and security notes.", href: "/changelog", enabled: releasesEnabled },
    { title: "Stack explorer", detail: "Compare the technologies behind public projects.", href: "/tools/stack-explorer", enabled: true },
  ].filter((item) => item.enabled);

  const flagship = [
    {
      name: "mcp-doctor",
      tag: "MCP security scanner",
      detail: "Scan Claude, Cursor, VS Code and Windsurf MCP configs for leaked secrets, dangerous permissions, tool poisoning and schema drift — scored 0–100, with one-command autofix.",
      href: "https://mcp-doctor.omnilert.tech",
      cta: "Try mcp-doctor",
    },
    {
      name: "Rattle by Example",
      tag: "Learn verified code",
      detail: "A worked guide to Anthropic's Rattle: each contract is shown broken first, then repaired, and every example is labelled sourced, illustrative or unverified.",
      href: "https://rattle.omnilert.tech",
      cta: "Read the guide",
    },
  ];
  const principles = [
    { title: "Built in the open", detail: "Repositories, changelogs and engineering notes are public by default — inspect the record, not the pitch." },
    { title: "Honest by design", detail: "Quotas, limits and maturity are documented as they are. No invented metrics, no dark patterns." },
    { title: "Trust infrastructure", detail: "Tooling that verifies AI-agent tooling: secrets, permissions, poisoning and drift, checked continuously." },
  ];

  return (
    <>
      <section className="border-b border-border">
        <Container className="py-20 md:py-28 xl:py-32">
          <div data-editorial-hero-item className="max-w-5xl">
            <p className="hero-fade text-sm font-medium uppercase tracking-widest text-muted-foreground">
              Independent software lab <span aria-hidden="true" className="text-accent">/</span> MCP trust &amp; developer APIs
            </p>
            <h1
              className="mt-8 text-balance text-display font-bold uppercase tracking-tight text-foreground"
              aria-label={studio.heroHeadline}
            >
              {studio.heroHeadline.split(" ").map((word, index, words) => (
                <Fragment key={word + "-" + index}>
                  <span aria-hidden="true" className="hero-word" data-i={index}>
                    {word}
                  </span>
                  {index < words.length - 1 ? " " : null}
                </Fragment>
              ))}
            </h1>
            <p className="hero-fade mt-8 max-w-2xl text-lead text-muted-foreground" data-hero-delay="350">
              {studio.heroSubheadline}
            </p>
            <div className="hero-fade mt-10 flex flex-wrap gap-3" data-hero-delay="550">
              <Link href="/projects" className={buttonStyles("primary")}>View work</Link>
              <Link href="/about" className={buttonStyles("ghost")}>About the lab</Link>
              <a href="https://github.com/omnilertlab" className={buttonStyles("ghost")} rel="noreferrer">GitHub ↗</a>
            </div>
            <dl className="hero-fade mt-14 grid max-w-3xl grid-cols-3 gap-6 border-t border-border pt-8" data-hero-delay="550">
              <div>
                <dt className="text-sm uppercase tracking-widest text-muted-foreground">Public projects</dt>
                <dd className="mt-2 text-4xl font-bold text-foreground">{projects.length}</dd>
              </div>
              <div>
                <dt className="text-sm uppercase tracking-widest text-muted-foreground">Flagships live</dt>
                <dd className="mt-2 text-4xl font-bold text-foreground">2</dd>
              </div>
              <div>
                <dt className="text-sm uppercase tracking-widest text-muted-foreground">Record</dt>
                <dd className="mt-2 text-4xl font-bold text-accent">Open</dd>
              </div>
            </dl>
          </div>
        </Container>
      </section>

      <section aria-labelledby="flagship-heading" className="border-b border-border">
        <Container className="py-14 md:py-20 xl:py-24">
          <Reveal>
            <p className="text-sm font-medium uppercase tracking-widest text-accent">Flagships</p>
            <h2 id="flagship-heading" className="mt-4 max-w-3xl text-balance text-display-sm font-bold tracking-tight text-foreground">
              Start with the two that are live.
            </h2>
          </Reveal>
          <div className="mt-10 grid gap-6 lg:grid-cols-2">
            {flagship.map((item) => (
              <Reveal key={item.name}>
                <article className="home-row flex h-full flex-col border border-border p-8 md:p-10">
                  <p className="text-sm font-medium uppercase tracking-widest text-accent">{item.tag}</p>
                  <h3 className="mt-4 text-4xl font-bold tracking-tight text-foreground">{item.name}</h3>
                  <p className="mt-4 flex-1 text-base leading-7 text-muted-foreground">{item.detail}</p>
                  <a href={item.href} rel="noreferrer" className="mt-8 inline-flex min-h-11 items-center gap-2 font-medium text-foreground">
                    {item.cta} <span aria-hidden="true" className="home-row-arrow text-accent">↗</span>
                  </a>
                </article>
              </Reveal>
            ))}
          </div>
        </Container>
      </section>

      <section aria-labelledby="project-ledger-heading">
        <Container className="py-14 md:py-20 xl:py-24">
          <Reveal>
            <div className="grid gap-5 md:grid-cols-12 md:items-end">
              <div className="md:col-span-7">
                <h2 id="project-ledger-heading" className="text-balance text-display-sm font-bold tracking-tight text-foreground">
                  Public work, with its sources.
                </h2>
              </div>
              <p className="max-w-prose text-base leading-7 text-muted-foreground md:col-span-5">
                Each entry links to the repository or published project notes. Source-backed drafts stay private until they are reviewed.
              </p>
            </div>
          </Reveal>
          <div className="mt-10">
            <ProjectLedger projects={projects} />
          </div>
        </Container>
      </section>

      <section aria-labelledby="principles-heading" className="border-y border-border">
        <Container className="py-14 md:py-20">
          <Reveal>
            <h2 id="principles-heading" className="text-heading-sm font-semibold tracking-tight text-foreground md:text-heading">
              How the lab works
            </h2>
          </Reveal>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {principles.map((item, index) => (
              <Reveal key={item.title}>
                <article className="home-row h-full border border-border p-8">
                  <p className="home-index font-mono text-sm text-accent">0{index + 1}</p>
                  <h3 className="mt-4 text-xl font-semibold text-foreground">{item.title}</h3>
                  <p className="mt-3 text-base leading-7 text-muted-foreground">{item.detail}</p>
                </article>
              </Reveal>
            ))}
          </div>
        </Container>
      </section>

      <section aria-labelledby="inspect-work-heading" className="border-b border-border">
        <Container className="py-14 md:py-20">
          <Reveal>
            <div className="grid gap-8 md:grid-cols-12">
              <div className="md:col-span-5">
                <h2 id="inspect-work-heading" className="text-heading-sm font-semibold tracking-tight text-foreground md:text-heading">
                  Inspect the work
                </h2>
                <p className="mt-4 max-w-prose text-base leading-7 text-muted-foreground">
                  Explore the engineering record and compare the technologies behind each public project.
                </p>
              </div>
              <div className="border-t border-border md:col-span-7">
                {inspectionLinks.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="group flex min-h-24 items-center justify-between gap-6 border-b border-border py-5"
                  >
                    <span>
                      <span className="block text-base font-medium text-foreground">{item.title}</span>
                      <span className="mt-1 block text-base leading-7 text-muted-foreground">{item.detail}</span>
                    </span>
                    <span aria-hidden="true" className="text-xl text-muted-foreground transition duration-base ease-micro group-hover:translate-x-1 group-hover:text-frost">↗</span>
                  </Link>
                ))}
              </div>
            </div>
          </Reveal>
        </Container>
      </section>

      {(releasesEnabled || roadmapEnabled) ? (
        <Reveal>
          <ReleaseRoadmap
            releases={releases}
            roadmap={roadmapPreview}
            releasesEnabled={releasesEnabled}
            roadmapEnabled={roadmapEnabled}
          />
        </Reveal>
      ) : null}
    </>
  );
}
