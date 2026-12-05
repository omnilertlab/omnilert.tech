import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Badge, Metric, MetricGrid, Section, buttonStyles } from "@/components/ui";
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
import { getPublicDivisions, getPublicBaseUrl, getStudioProfile } from "@/lib/content/studio";
import { absoluteSiteUrl, repositoryBelongsToFounderProfile, serializeJsonLd } from "@/lib/seo";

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

const syncDateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const studio = await getStudioProfile();
  if (studio.featureFlags.publicSiteEnabled === false) notFound();
  const project = await getPublicProject(slug, {
    docsEnabled: studio.featureFlags.docsEnabled !== false,
    releasesEnabled: studio.featureFlags.releasesEnabled !== false,
  });
  if (!project) return { title: "Project not found" };
  const markdownAllowed = project.contentOrigin !== "demo";
  return {
    title: project.name,
    description: project.summary,
    alternates: {
      canonical: "/projects/" + project.slug,
      ...(markdownAllowed ? { types: { "text/markdown": "/projects/" + project.slug + ".md" } } : {}),
    },
    openGraph: {
      title: project.name,
      description: project.summary,
      type: "article",
      url: "/projects/" + project.slug,
    },
    ...(markdownAllowed ? {} : { robots: { index: false, follow: false } }),
  };
}

export default async function ProjectPage({ params }: PageProps) {
  const { slug } = await params;
  const studio = await getStudioProfile();
  const flags = studio.featureFlags;
  if (flags.publicSiteEnabled === false) notFound();
  const docsEnabled = flags.docsEnabled !== false;
  const roadmapEnabled = flags.roadmapEnabled !== false;
  const releasesEnabled = flags.releasesEnabled !== false;
  const project = await getPublicProject(slug, { docsEnabled, releasesEnabled });
  if (!project) notFound();
  const nonce = (await headers()).get(CSP_NONCE_HEADER) ?? undefined;

  const [docs, releases, roadmap, relationships, divisions, baseUrl] = await Promise.all([
    docsEnabled ? getPublicDocs(project.id) : Promise.resolve([]),
    releasesEnabled ? getPublicReleases(project.id) : Promise.resolve([]),
    roadmapEnabled ? getPublicRoadmap(project.id) : Promise.resolve([]),
    getPublicRelationships(project.id),
    getPublicDivisions(),
    getPublicBaseUrl(),
  ]);
  const division = divisions.find((entry) => entry.id === project.divisionId);
  const planned = roadmap.filter((item) => item.status === "planned" || item.status === "in_progress").slice(0, 6);
  const architecture = project.architecture;
  const subnavItems = SUBNav_ITEMS.filter((item) =>
    (item.id !== "docs" || docsEnabled)
    && (item.id !== "roadmap" || roadmapEnabled)
    && (item.id !== "releases" || releasesEnabled),
  );
  const architectureLayout = layoutArchitecture(architecture.nodes, architecture.edges);
  const architectureSvg = architectureLayout.nodes.length > 0
    ? renderArchitectureSvg(architectureLayout, "Architecture of " + project.name)
    : null;
  const sourceSyncedAt = project.contentOrigin === "github" ? project.githubSyncedAt : null;
  const repository = project.links.find((link) => link.kind === "repo" || link.kind === "repository");

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareSourceCode",
    name: project.name,
    description: project.summary,
    codeRepository: repository?.href,
    programmingLanguage: project.languages.map((language) => language.name),
    ...(repositoryBelongsToFounderProfile(repository?.href, studio.founderProfileUrl)
      ? { author: { "@id": absoluteSiteUrl(baseUrl, "/about#founder") } }
      : {}),
  };

  return (
    <>
      {/* Nonced for the strict document CSP ([AUD-SEC-2]) - see the home page. */}
      {project.contentOrigin !== "demo" ? (
        <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      ) : null}
      <Section className="pt-12">
        <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
          <ol className="flex flex-wrap gap-2">
            <li><Link href="/" className="hover:text-foreground">Home</Link></li>
            <li aria-hidden="true">/</li>
            <li><Link href="/projects" className="hover:text-foreground">Projects</Link></li>
            <li aria-hidden="true">/</li>
            <li aria-current="page" className="text-foreground">{project.name}</li>
          </ol>
        </nav>

        <div className="mt-8 flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-3xl">
            <p className="text-sm font-medium text-muted-foreground">{division?.name ?? "General"}</p>
            <h1 className="mt-3 text-heading font-semibold tracking-tight text-foreground">{project.name}</h1>
            <p className="mt-4 max-w-prose text-lg leading-8 text-muted-foreground">{project.tagline}</p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <StatusBadge status={project.status} />
              {releasesEnabled && project.latestRelease ? (
                <Badge tone="neutral">{project.latestRelease.version}</Badge>
              ) : null}
              {project.contentOrigin !== "demo" ? (
                <CopyButton
                  value={"/projects/" + project.slug + ".md"}
                  ariaLabel={"Copy .md URL for " + project.name}
                  copiedAriaLabel={"Copied .md URL for " + project.name}
                />
              ) : null}
              {project.links
                .filter((link) => link.kind !== "docs" || (docsEnabled && project.contentOrigin !== "demo"))
                .map((link) => (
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

        <p className="mt-6 max-w-prose text-base leading-7 text-muted-foreground">
          {sourceSyncedAt
            ? "GitHub source last synced " + syncDateFormat.format(sourceSyncedAt) + "."
            : repository
              ? "Repository linked. Source metadata has not been synced."
              : "Founder-maintained project record."}
        </p>

        <MetricGrid className="mt-10">
          {docsEnabled ? <Metric label="Published docs" value={String(project.docsCount)} numericValue={project.docsCount} /> : null}
          {releasesEnabled ? <Metric label="Published releases" value={String(project.releasesCount)} numericValue={project.releasesCount} /> : null}
          <Metric label="Record updated" value={project.updatedAt.toISOString().slice(0, 10)} />
        </MetricGrid>

        {sourceSyncedAt ? (
          <div className="mt-10 border-y border-border py-6">
            <h2 className="text-lg font-semibold text-foreground">GitHub snapshot</h2>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">Repository metadata captured at the last successful source sync.</p>
            <MetricGrid className="mt-5">
              <Metric label="Stars" value={project.stars.toLocaleString("en-US")} numericValue={project.stars} />
              <Metric label="Forks" value={project.forks.toLocaleString("en-US")} numericValue={project.forks} />
              <Metric label="Open issues" value={project.openIssues.toLocaleString("en-US")} numericValue={project.openIssues} />
              <Metric label="Commits / 30d" value={String(project.commits30d)} numericValue={project.commits30d} />
            </MetricGrid>
          </div>
        ) : null}
      </Section>

      <div className="border-t border-border">
        <ProjectSubnav items={subnavItems} />

        <Section className="pt-12">
        <div className="grid gap-12 md:grid-cols-12">
          <div className="min-w-0 md:col-span-8">
            <div id="overview" className="scroll-mt-52">
              <Markdown>{project.descriptionMarkdown}</Markdown>
            </div>

            <div id="architecture" className="mt-16 scroll-mt-52">
              <h2 className="text-heading-sm font-semibold tracking-tight text-foreground">Architecture</h2>
              {architecture.summary.length > 0 ? (
                <p className="mt-3 max-w-prose text-base leading-7 text-muted-foreground">{architecture.summary}</p>
              ) : null}
              {architectureSvg === null ? (
                <p className="mt-4 text-sm text-muted-foreground">No architecture diagram is recorded for this project.</p>
              ) : (
                <>
                  <div
                    data-testid="architecture-diagram"
                    className="mt-6 scroll-region overflow-x-auto rounded border border-border p-4 text-foreground"
                    tabIndex={0}
                    dangerouslySetInnerHTML={{ __html: architectureSvg }}
                  />
                  <table data-testid="architecture-table" className="mt-6 w-full border-collapse text-sm">
                    <caption className="text-left text-xs text-muted-foreground">
                      Companion table for the diagram above: every component and every connection it draws.
                    </caption>
                    <thead>
                      <tr className="border-b border-border text-left text-sm text-muted-foreground">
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
                          <tr key={node.name} className="border-b border-border align-top">
                            <th scope="row" className="py-2 pr-4 text-left font-mono text-xs text-foreground">{node.label}</th>
                            <td className="py-2 pr-4 font-mono text-xs text-muted-foreground">{node.column + 1}</td>
                            <td className="py-2 text-xs text-muted-foreground">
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

            <div id="demo" className="mt-16 scroll-mt-52">
              <h2 className="text-heading-sm font-semibold tracking-tight text-foreground">Demo</h2>
              {project.demoSpec.kind === "none" ? (
                <p className="mt-4 text-base text-muted-foreground">No interactive demo recorded for this project.</p>
              ) : (
                <div className="mt-6">
                  <DemoRunner spec={project.demoSpec} />
                </div>
              )}
            </div>
            {docsEnabled ? (
              <div id="docs" className="mt-16 scroll-mt-52">
                <h2 className="text-heading-sm font-semibold tracking-tight text-foreground">Documentation</h2>
                {docs.length === 0 ? (
                  <p className="mt-4 text-base text-muted-foreground">No documentation has been published for this project yet.</p>
                ) : (
                  <ul className="mt-6 divide-y divide-line border-y border-border">
                    {docs.map((doc) => (
                      <li key={doc.id} className="py-4">
                        <Link href={"/projects/" + project.slug + "/docs/" + doc.slug} className="group flex items-start justify-between gap-6">
                          <div>
                            <p className="text-sm font-medium text-foreground group-hover:underline">{doc.title}</p>
                            <p className="mt-1 text-base leading-7 text-muted-foreground">{doc.summary}</p>
                          </div>
                          <span className="shrink-0 font-mono text-xs text-muted-foreground">{doc.tokenEstimate} tok</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : null}

            {releasesEnabled ? (
              <div id="releases" className="mt-16 scroll-mt-52">
                <div className="flex items-end justify-between gap-4">
                  <h2 className="text-heading-sm font-semibold tracking-tight text-foreground">Releases</h2>
                  <Link href={"/projects/" + project.slug + "/changelog"} className={buttonStyles("ghost", "sm")}>All releases</Link>
                </div>
                {releases.length === 0 ? (
                  <p className="mt-4 text-base text-muted-foreground">No releases have been published for this project yet.</p>
                ) : (
                  <ol className="mt-6 space-y-4">
                    {releases.slice(0, 4).map((release) => (
                      <li key={release.id} className="rounded border border-border p-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-medium text-foreground">{release.version}</span>
                          <span className="text-sm text-muted-foreground">{release.title}</span>
                          <time className="ml-auto text-xs text-muted-foreground" dateTime={release.releasedAt.toISOString()}>
                            {release.releasedAt.toISOString().slice(0, 10)}
                          </time>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            ) : null}
          </div>

          <aside className="min-w-0 md:col-span-4 md:border-l md:border-border md:pl-8">
            <h2 className="text-sm font-medium text-muted-foreground">Stack</h2>
            <TagList tags={project.stack} max={12} className="mt-3" />

            {sourceSyncedAt && project.languages.length > 0 ? (
              <div className="mt-8">
                <h2 className="text-sm font-medium text-muted-foreground">Languages</h2>
                <ul className="mt-3 space-y-2">
                  {project.languages.map((language) => (
                    <li key={language.name} className="flex items-center justify-between text-sm">
                      <span className="text-foreground">{language.name}</span>
                      <span className="font-mono text-xs text-muted-foreground">{language.percentage.toFixed(1)}%</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {roadmapEnabled ? (
              <div id="roadmap" className="mt-8 scroll-mt-52">
                <h2 className="text-sm font-medium text-muted-foreground">Roadmap</h2>
                {planned.length > 0 ? (
                  <ol className="mt-3 space-y-3">
                    {planned.map((item) => (
                      <li key={item.id} className="border-t border-border pt-3">
                        <p className="text-sm text-foreground">{item.title}</p>
                        <p className="mt-1 text-xs text-muted-foreground">{item.quarterLabel ?? item.status}</p>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="mt-3 text-xs text-muted-foreground">No roadmap items currently planned.</p>
                )}
              </div>
            ) : null}

            <div id="ecosystem" className="mt-8 scroll-mt-52">
              <h2 className="text-sm font-medium text-muted-foreground">Ecosystem</h2>
              {relationships.length > 0 ? (
                <ul className="mt-3 space-y-2">
                  {relationships.map((relationship) => (
                    <li key={relationship.slug + relationship.kind}>
                      <Link href={"/projects/" + relationship.slug} className="text-sm text-foreground hover:underline">
                        {relationship.name}
                      </Link>
                      <span className="ml-2 text-xs text-muted-foreground">{relationship.label ?? relationship.kind}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-base text-muted-foreground">No ecosystem dependencies or related projects recorded.</p>
              )}
            </div>
          </aside>
        </div>
        </Section>
      </div>
    </>
  );
}
