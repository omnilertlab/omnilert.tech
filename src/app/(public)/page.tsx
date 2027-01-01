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
      name: "Plasma",
      tag: "Container TUI + safe MCP · Written in Blood",
      detail: "Stop running docker system prune blind. See what containers cost, reclaim gigabytes with a byte-exact dry-run preview (volumes locked by default), and diagnose Exit 137 / OOM crashes in plain English — in a ~1 MB binary.",
      href: "https://omnilertlab.github.io/plasma/",
      cta: "See Plasma",
      proof: "~1 MB single binary · 1.2 ms cold start · read-only by default · confirm-gated MCP. Docker/Podman verified in CI; Colima/OrbStack experimental on real Macs. Install: brew install omnilertlab/tap/plasma",
      links: [
        { label: "GitHub", href: "https://github.com/omnilertlab/plasma" },
        { label: "Preview video", href: "https://omnilertlab.github.io/plasma/" },
        { label: "Benchmarks", href: "https://github.com/omnilertlab/plasma/blob/main/docs/BENCHMARKS.md" },
      ],
    },
    {
      name: "mcp-doctor",
      tag: "MCP security scanner",
      detail: "Scan Claude, Cursor, VS Code and Windsurf MCP configs for leaked secrets, dangerous permissions, tool poisoning and schema drift — scored 0–100, with one-command autofix.",
      href: "https://mcp-doctor.omnilert.tech",
      cta: "Try mcp-doctor",
      proof: "Output: 0–100 score, masked secrets, autofix diff. Listed on Glama; run it with npx @omnilertlab/mcp-doctor.",
      links: [
        { label: "Glama", href: "https://glama.ai/mcp/servers/omnilertlab/mcp-doctor" },
        { label: "Star on GitHub", href: "https://github.com/omnilertlab/mcp-doctor" },
        { label: "Docs", href: "https://mcp-doctor.omnilert.tech" },
        { label: "48h Hardening Audit — £149", href: "https://buy.polar.sh/polar_cl_FZmpMQDlAI0CYwTdhcsEPQ91gsFkHx5bg6xue3DHrgd" },
      ],
    },
    {
      name: "Rattle by Example",
      tag: "Learn verified code",
      detail: "A worked guide to Anthropic's Rattle: each contract is shown broken first, then repaired, and every example is labelled sourced, illustrative or unverified.",
      href: "https://rattle.omnilert.tech",
      cta: "Read the guide",
      proof: "Output: 9 break-the-proof levels, 10 chapters, sourced/illustrative labels on every example.",
      links: [
        { label: "Star on GitHub", href: "https://github.com/omnilertlab/rattle-by-example" },
        { label: "Chapters", href: "https://rattle.omnilert.tech/#chapters" },
      ],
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
        <Container className="py-16 md:py-24 xl:py-28">
          <div data-editorial-hero-item className="grid gap-16 lg:grid-cols-12"><div className="lg:col-span-8">
            <p className="hero-fade text-sm font-medium uppercase tracking-widest text-muted-foreground">
              Independent lab / MCP trust & APIs
            </p>
            <h1
              className="mt-6 max-w-3xl text-balance text-display-hero font-bold uppercase tracking-tight text-foreground"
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
            <p className="hero-fade mt-6 max-w-xl text-lead text-muted-foreground" data-hero-delay="350">
              {studio.heroSubheadline}
            </p>
            <div className="hero-fade mt-10 flex flex-wrap gap-3" data-hero-delay="550">
              <Link href="/projects" className={buttonStyles("primary")}>View work</Link>
              <Link href="/pilot?utm_source=omnilert.tech&utm_medium=referral&utm_campaign=149-pilot&utm_content=homepage-hero" className={buttonStyles("ghost")}>$149 competitor-delta pilot</Link>
                <Link href="/mcp-pilot?utm_source=omnilert.tech&utm_medium=referral&utm_campaign=mcp-pilot-499&utm_content=homepage-hero" className={buttonStyles("ghost")}>$499 MCP pilot</Link>
              <a href="https://github.com/omnilertlab/mcp-doctor" className={buttonStyles("ghost")} rel="noreferrer">★ Star mcp-doctor</a>
            </div>
            <dl className="hero-fade mt-12 grid max-w-3xl grid-cols-2 gap-6 border-t border-border pt-6" data-hero-delay="550">
              <div>
                <dt className="text-sm uppercase tracking-widest text-muted-foreground">Public projects</dt>
                <dd className="mt-2 text-4xl font-bold text-foreground">{projects.length}</dd>
              </div>
              <div>
                <dt className="text-sm uppercase tracking-widest text-muted-foreground">Flagships live</dt>
                <dd className="mt-2 text-4xl font-bold text-foreground">3</dd>
              </div>
            </dl>
            </div>
            <aside className="hero-fade hidden lg:col-span-4 lg:block" data-hero-delay="550" aria-label="Lab index">
              <div className="border border-border-strong p-7">
                <p className="font-mono text-sm uppercase tracking-widest text-accent">Lab index</p>
                <ul className="mt-6 space-y-3.5 font-mono text-sm text-muted-foreground">
                  <li className="home-dotted pb-3"><span className="text-foreground">01</span> Plasma — reclaim</li>
                  <li className="home-dotted pb-3"><span className="text-foreground">02</span> mcp-doctor — scan</li>
                  <li className="home-dotted pb-3"><span className="text-foreground">03</span> Rattle — prove</li>
                  <li className="home-dotted pb-3"><span className="text-foreground">04</span> Edge APIs — screen</li>
                  <li className="home-dotted pb-3"><span className="text-foreground">05</span> mcp-lock — pin</li>
                  <li><span className="text-foreground">06</span> Camber — evidence</li>
                </ul>
                <p className="home-stamp mt-8 inline-block border border-accent px-3 py-1 font-mono text-sm uppercase tracking-widest text-accent">Record open</p>
              </div>
            </aside>
          </div>
        </Container>
      </section>

      <section aria-labelledby="flagship-heading" className="border-b border-border">
        <Container className="py-14 md:py-20 xl:py-24">
          <Reveal>
            <p className="text-sm font-medium uppercase tracking-widest text-accent">Flagships</p>
            <h2 id="flagship-heading" className="mt-4 max-w-3xl text-balance text-display-sm font-bold tracking-tight text-foreground">
              Start with the three that are live.
            </h2>
          </Reveal>
          <div className="mt-10 grid gap-6 lg:grid-cols-2">
            {flagship.map((item) => (
              <Reveal key={item.name}>
                <article className="home-row flex h-full flex-col border border-border p-8 md:p-10">
                  <p className="text-sm font-medium uppercase tracking-widest text-accent">{item.tag}</p>
                  <h3 className="mt-4 text-4xl font-bold tracking-tight text-foreground">{item.name}</h3>
                  <p className="mt-4 text-base leading-7 text-muted-foreground">{item.detail}</p>
                  <p className="mt-4 flex-1 border-l-2 border-accent pl-4 font-mono text-base leading-7 text-muted-foreground">{item.proof}</p>
                  <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2">
                    <a href={item.href} rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 font-medium text-foreground">
                      {item.cta} <span aria-hidden="true" className="home-row-arrow text-accent">↗</span>
                    </a>
                    {item.links.map((link) => (
                      <a key={link.label} href={link.href} rel="noreferrer" className="ghost-underline inline-flex min-h-11 items-center text-sm text-muted-foreground hover:text-foreground">{link.label}</a>
                    ))}
                  </div>
                </article>
              </Reveal>
            ))}
          </div>
          <Reveal>
            <article className="home-row mt-6 border border-border p-8 md:p-10">
              <p className="text-sm font-medium uppercase tracking-widest text-accent">Done-for-you pilot · $149 one-off</p>
              <h3 className="mt-4 text-4xl font-bold tracking-tight text-foreground">Competitor price &amp; stock delta</h3>
              <p className="mt-4 max-w-prose text-base leading-7 text-muted-foreground">
                Name the Shopify competitor stores you watch. We build a human-verified
                whole-catalogue baseline and send your first delta report — price cuts,
                stock-outs, restocks and new variants, before/after on every row —
                within 5 business days of intake. Refund if a named store is blocked
                or not on Shopify. Not an alerts subscription.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2">
                <Link href="/pilot?utm_source=omnilert.tech&utm_medium=referral&utm_campaign=149-pilot&utm_content=homepage-flagships" className="inline-flex min-h-11 items-center gap-2 font-medium text-foreground">
                  Start the $149 pilot <span aria-hidden="true" className="home-row-arrow text-accent">→</span>
                </Link>
                <Link href="/pilot/sample?utm_source=omnilert.tech&utm_medium=referral&utm_campaign=149-pilot&utm_content=homepage-flagships" className="ghost-underline inline-flex min-h-11 items-center text-sm text-muted-foreground hover:text-foreground">See a labelled sample report</Link>
              </div>
            </article>
          </Reveal>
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
                Current work first. Archived and earlier projects stay reachable from the full project index, not featured here.
              </p>
            </div>
          </Reveal>
          <div className="mt-10">
            <ProjectLedger projects={projects.filter((project) => !["foliashop", "qbx-toolkit", "metaculus-forecasting", "fluenva-lms"].includes(project.slug))} />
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

      <section aria-labelledby="product-index-heading" className="border-b border-border">
        <Container className="py-14 md:py-20">
          <Reveal>
            <h2 id="product-index-heading" className="text-heading-sm font-semibold tracking-tight text-foreground md:text-heading">The bench, in order</h2>
          </Reveal>
          <div className="mt-10 border-t border-border">
            {[
              { n: "01", name: "mcp-doctor", what: "Finds leaked secrets and poisoned tools in MCP configs.", href: "https://mcp-doctor.omnilert.tech" },
              { n: "02", name: "Rattle by Example", what: "Teaches contracts by breaking proofs first.", href: "https://rattle.omnilert.tech" },
              { n: "03", name: "Edge APIs", what: "Sanctions and compliance screening with documented quotas.", href: "/projects/edge-apis" },
              { n: "04", name: "mcp-lock", what: "Lockfiles that catch MCP schema drift before it ships.", href: "https://github.com/omnilertlab/mcp-lock" },
              { n: "05", name: "Camber", what: "Evidence packs for CRA readiness, measured honestly.", href: "https://camber.omnilert.tech" },
            ].map((item) => (
              <a key={item.n} href={item.href} rel="noreferrer" className="home-row group grid min-h-24 grid-cols-12 items-center gap-4 border-b border-border py-5">
                <span className="home-index col-span-2 font-mono text-accent md:col-span-1">{item.n}</span>
                <span className="col-span-10 text-xl font-semibold text-foreground md:col-span-4">{item.name}</span>
                <span className="col-span-10 col-start-3 text-base leading-7 text-muted-foreground md:col-span-6 md:col-start-auto">{item.what}</span>
                <span aria-hidden="true" className="home-row-arrow col-span-1 hidden text-xl md:block">↗</span>
              </a>
            ))}
          </div>
          <Reveal>
            <div className="mt-14 grid gap-6 border border-border-strong p-8 md:grid-cols-12 md:items-center md:p-10">
              <div className="md:col-span-8">
                <h2 className="text-heading-sm font-semibold tracking-tight text-foreground">Building agent tooling and want it checked?</h2>
                <p className="mt-3 max-w-prose text-base leading-7 text-muted-foreground">Write to the lab. One inbox, read by the person who builds the tools — no sales sequence, no newsletter funnel.</p>
              </div>
              <div className="flex flex-wrap gap-3 md:col-span-4 md:justify-end">
                <a href={"mailto:" + studio.supportEmail} className={buttonStyles("primary")}>Email the lab</a>
                <a href="https://github.com/omnilertlab" rel="noreferrer" className={buttonStyles("ghost")}>GitHub ↗</a>
              </div>
            </div>
          </Reveal>
        </Container>
      </section>

      {(releasesEnabled || roadmapEnabled) ? (
        <Reveal>
          <ReleaseRoadmap
            releases={releases.length > 0 ? releases : [{ id: "mcp-doctor-050", projectSlug: "omnilert-lab", projectName: "mcp-doctor", version: "v0.5.0", title: "Instruction-file scanning, lethal-trifecta analysis and autofix auto-pin", isPrerelease: false, releasedAt: new Date("2026-12-23") }]}
            roadmap={roadmapPreview.length > 0 ? roadmapPreview : [
              { id: "npm", projectSlug: "omnilert-lab", projectName: "mcp-doctor", title: "Live on npm and the Official MCP Registry", description: "One command: npx @omnilertlab/mcp-doctor — scans your MCP configs offline and scores them 0-100.", status: "shipped", quarterLabel: null },
              { id: "rattle", projectSlug: "omnilert-lab", projectName: "Rattle by Example", title: "In-site animated lessons for every chapter", description: "Example-led lessons instead of text-only chapters.", status: "in_progress", quarterLabel: null },
            ]}
            releasesEnabled={releasesEnabled}
            roadmapEnabled={roadmapEnabled}
          />
        </Reveal>
      ) : null}
    </>
  );
}
