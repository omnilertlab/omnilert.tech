import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Badge, Metric, MetricGrid, Section, buttonStyles } from "@/components/ui";
import { HealthBadge } from "@/components/ui/health-badge";
import { StatusBadge } from "@/components/ui/status-badge";
import { TagList } from "@/components/ui/tag-list";
import { CopyButton } from "@/components/ui/copy-button";
import { Markdown } from "@/components/markdown";
import { ProjectSubnav } from "@/components/project-subnav";
import { DemoRunner } from "@/components/demo-runner";
import { CSP_NONCE_HEADER } from "@/lib/security/headers";
import { layoutArchitecture, renderArchitectureSvg } from "@/lib/content/architecture";
import {
  getPublicDocs,
  getPublicProject,
  getPublicReleases,
  getPublicRelationships,
  getPublicRoadmap,
} from "@/lib/content/projects";
import { getPublicDivisions, getStudioProfile } from "@/lib/content/studio";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

/** The seven sections the brief names for the project landing sub-nav ([PUB-4]). */
const SUBNav_ITEMS = [
  { id: "overview", label: "Overview" },
  { id: "architecture", label: "Architecture" },
  { id: "demo", label: "Demo" },
  { id: "docs", label: "Docs" },
  { id: "roadmap", label: "Roadmap" },
  { id: "releases", label: "Releases" },
  { id: "ecosystem", label: "Ecosystem" },
];

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const project = await getPublicProject(slug);
  if (!project) return { title: "Project not found" };
  return {
    title: project.name,
    description: project.summary,
    alternates: {
      canonical: "/projects/" + project.slug,
      types: { "text/markdown": "/projects/" + project.slug + ".md" },
    },
    openGraph: {
      title: project.name,
      description: project.summary,
      type: "article",
      url: "/projects/" + project.slug,
    },
  };
}

export default async function ProjectPage({ params }: PageProps) {
  const { slug } = await params;
  const project = await getPublicProject(slug);
  if (!project) notFound();
  const nonce = (await headers()).get(CSP_NONCE_HEADER) ?? undefined;

  const [docs, releases, roadmap, relationships, divisions, studio] = await Promise.all([
    getPublicDocs(project.id),
    getPublicReleases(project.id),
    getPublicRoadmap(project.id),
    getPublicRelationships(project.id),
    getPublicDivisions(),
    getStudioProfile(),
  ]);
  const division = divisions.find((entry) => entry.id === project.divisionId);
  const planned = roadmap.filter((item) => item.status === "planned" || item.status === "in_progress").slice(0, 6);
  const architecture = project.architecture;
  const architectureLayout = layoutArchitecture(architecture.nodes, architecture.edges);
  const architectureSvg = architectureLayout.nodes.length > 0
    ? renderArchitectureSvg(architectureLayout, "Architecture of " + project.name)
    : null;


  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareSourceCode",
    name: project.name,
    description: project.summary,
    codeRepository: project.links.find((link) => link.kind === "repository")?.href,
    programmingLanguage: project.languages.map((language) => language.name),
    author: { "@type": "Organization", name: studio.studioName },
  };

  return (
    <>
      {/* Nonced for the strict document CSP ([AUD-SEC-2]) - see the home page. */}
      <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <Section className="pt-12">
        <nav aria-label="Breadcrumb" className="text-xs text-muted">
          <ol className="flex gap-2">
            <li><Link href="/" className="hover:text-ink">Home</Link></li>
            <li aria-hidden="true">/</li>
            <li><Link href="/projects" className="hover:text-ink">Projects</Link></li>
            <li aria-hidden="true">/</li>
            <li aria-current="page" className="text-ink">{project.name}</li>
          </ol>
        </nav>

        <div className="mt-8 flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-3xl">
            <p className="text-xs font-medium uppercase tracking-widest text-muted">{division?.name ?? "Studio"}</p>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight text-ink md:text-5xl">{project.name}</h1>
            <p className="mt-4 max-w-prose text-lg leading-8 text-muted">{project.tagline}</p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <StatusBadge status={project.status} />
              <HealthBadge score={project.healthScore} />
              {project.latestRelease ? (
                <Badge tone="neutral">{project.latestRelease.version}</Badge>
              ) : null}
              <CopyButton value={"/projects/" + project.slug + ".md"} />
              {project.links.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  className={buttonStyles("ghost", "sm")}
                  rel="noreferrer noopener"
                  target="_blank"
                >
                  {link.label}
                </a>
              ))}
            </div>
          </div>
        </div>

        <MetricGrid className="mt-12">
          <Metric label="Stars" value={project.stars.toLocaleString("en-US")} />
          <Metric label="Commits / 30d" value={String(project.commits30d)} />
          <Metric label="Docs" value={String(project.docsCount)} hint={project.releasesCount + " releases"} />
          <Metric label="Uptime / 90d" value={project.uptime90dPct.toFixed(2) + "%"} />
        </MetricGrid>
      </Section>

      <Section className="border-t border-line py-0">
        <div className="-mx-6">
          <ProjectSubnav items={SUBNav_ITEMS} />
        </div>
      </Section>

      <Section className="border-t border-line pt-12">
        <div className="grid gap-12 md:grid-cols-12">
          <div className="min-w-0 md:col-span-8">
            <div id="overview" className="scroll-mt-32">
              <Markdown>{project.descriptionMarkdown}</Markdown>
            </div>

            <div id="architecture" className="mt-16 scroll-mt-32">
              <h2 className="text-2xl font-semibold tracking-tight text-ink">Architecture</h2>
              {architecture.summary.length > 0 ? (
                <p className="mt-3 max-w-prose text-sm leading-7 text-muted">{architecture.summary}</p>
              ) : null}
              {architectureSvg === null ? (
                <p className="mt-4 text-sm text-muted">No architecture diagram is recorded for this project.</p>
              ) : (
                <>
                  <div
                    data-testid="architecture-diagram"
                    className="mt-6 scroll-region overflow-x-auto rounded border border-line p-4 text-ink"
                    tabIndex={0}
                    dangerouslySetInnerHTML={{ __html: architectureSvg }}
                  />
                  <table data-testid="architecture-table" className="mt-6 w-full border-collapse text-sm">
                    <caption className="text-left text-xs text-muted">
                      Companion table for the diagram above: every component and every connection it draws.
                    </caption>
                    <thead>
                      <tr className="border-b border-line text-left text-xs uppercase tracking-widest text-muted">
                        <th scope="col" className="py-2 pr-4 font-medium">Component</th>
                        <th scope="col" className="py-2 pr-4 font-medium">Column</th>
                        <th scope="col" className="py-2 font-medium">Connections</th>
                      </tr>
                    </thead>
                    <tbody>
                      {architectureLayout.nodes.map((node) => {
                        const outgoing = architectureLayout.edges.filter((edge) => edge.from === node.name);
                        const incoming = architectureLayout.edges.filter((edge) => edge.to === node.name);
                        const connections = [
                          ...incoming.map((edge) => edge.from + " \u2192 this" + (edge.label === null ? "" : " (" + edge.label + ")")),
                          ...outgoing.map((edge) => "this \u2192 " + edge.to + (edge.label === null ? "" : " (" + edge.label + ")")),
                        ];
                        return (
                          <tr key={node.name} className="border-b border-line align-top">
                            <th scope="row" className="py-2 pr-4 text-left font-mono text-xs text-ink">{node.label}</th>
                            <td className="py-2 pr-4 font-mono text-xs text-muted">{node.column + 1}</td>
                            <td className="py-2 text-xs text-muted">
                              {connections.length === 0 ? "none recorded" : connections.join("; ")}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </>
              )}
            </div>

            <div id="demo" className="mt-16 scroll-mt-32">
              <h2 className="text-2xl font-semibold tracking-tight text-ink">Demo</h2>
              {project.demoSpec.kind === "none" ? (
                <p className="mt-4 text-sm text-muted">No interactive demo recorded for this project.</p>
              ) : (
                <div className="mt-6">
                  <DemoRunner spec={project.demoSpec} />
                </div>
              )}
            </div>
            {docs.length > 0 ? (
              <div id="docs" className="mt-16 scroll-mt-32">
                <h2 className="text-2xl font-semibold tracking-tight text-ink">Documentation</h2>
                <ul className="mt-6 divide-y divide-line border-y border-line">
                  {docs.map((doc) => (
                    <li key={doc.id} className="py-4">
                      <Link href={"/projects/" + project.slug + "/docs/" + doc.slug} className="group flex items-start justify-between gap-6">
                        <div>
                          <p className="text-sm font-medium text-ink group-hover:underline">{doc.title}</p>
                          <p className="mt-1 text-sm text-muted">{doc.summary}</p>
                        </div>
                        <span className="shrink-0 font-mono text-xs text-muted">{doc.tokenEstimate} tok</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {releases.length > 0 ? (
              <div id="releases" className="mt-16 scroll-mt-32">
                <div className="flex items-end justify-between gap-4">
                  <h2 className="text-2xl font-semibold tracking-tight text-ink">Releases</h2>
                  <Link href={"/projects/" + project.slug + "/changelog"} className={buttonStyles("ghost", "sm")}>All releases</Link>
                </div>
                <ol className="mt-6 space-y-4">
                  {releases.slice(0, 4).map((release) => (
                    <li key={release.id} className="rounded border border-line p-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-medium text-ink">{release.version}</span>
                        <span className="text-sm text-muted">{release.title}</span>
                        <time className="ml-auto text-xs text-muted" dateTime={release.releasedAt.toISOString()}>
                          {release.releasedAt.toISOString().slice(0, 10)}
                        </time>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}
          </div>

          <aside className="min-w-0 md:col-span-4 md:border-l md:border-line md:pl-8">
            <h2 className="text-xs font-medium uppercase tracking-widest text-muted">Stack</h2>
            <TagList tags={project.stack} max={12} className="mt-3" />

            {project.languages.length > 0 ? (
              <div className="mt-8">
                <h2 className="text-xs font-medium uppercase tracking-widest text-muted">Languages</h2>
                <ul className="mt-3 space-y-2">
                  {project.languages.map((language) => (
                    <li key={language.name} className="flex items-center justify-between text-sm">
                      <span className="text-ink">{language.name}</span>
                      <span className="font-mono text-xs text-muted">{language.percentage.toFixed(1)}%</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div id="roadmap" className="mt-8 scroll-mt-32">
              <h2 className="text-xs font-medium uppercase tracking-widest text-muted">Roadmap</h2>
              {planned.length > 0 ? (
                <ol className="mt-3 space-y-3">
                  {planned.map((item) => (
                    <li key={item.id} className="border-t border-line pt-3">
                      <p className="text-sm text-ink">{item.title}</p>
                      <p className="mt-1 text-xs text-muted">{item.quarterLabel ?? item.status}</p>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-3 text-xs text-muted">No roadmap items currently planned.</p>
              )}
            </div>

            <div id="ecosystem" className="mt-8 scroll-mt-32">
              <h2 className="text-xs font-medium uppercase tracking-widest text-muted">Ecosystem</h2>
              {relationships.length > 0 ? (
                <ul className="mt-3 space-y-2">
                  {relationships.map((relationship) => (
                    <li key={relationship.slug + relationship.kind}>
                      <Link href={"/projects/" + relationship.slug} className="text-sm text-ink hover:underline">
                        {relationship.name}
                      </Link>
                      <span className="ml-2 text-xs text-muted">{relationship.label ?? relationship.kind}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-xs text-muted">No ecosystem dependencies or related projects recorded.</p>
              )}
            </div>
          </aside>
        </div>
      </Section>
    </>
  );
}
