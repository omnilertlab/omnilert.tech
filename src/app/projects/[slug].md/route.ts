import { getPublicDocs, getPublicProject, getPublicReleases } from "@/lib/content/projects";
import { guardPublicMachineRoute, markdownHeaders } from "@/lib/content/agent-surfaces";
import { getStudioProfile } from "@/lib/content/studio";
import { buildSectionIndex, sliceSection } from "@/lib/content/markdown-sections";

export const dynamic = "force-dynamic";

interface RouteContext { params: Promise<{ slug: string }>; }

/** URL of the section listing and of one sliced section ([AGT-6]). */
const SECTION_PARAM = "section";
const SECTIONS_PARAM = "sections";
const BUDGET_PARAM = "tokenBudget";

export async function GET(request: Request, context: RouteContext) {
  const unavailable = await guardPublicMachineRoute();
  if (unavailable) return unavailable;
  const { slug } = await context.params;
  const project = await getPublicProject(slug, { docsEnabled: false, releasesEnabled: false });
  if (!project || project.contentOrigin === "demo") {
    return new Response("# Not found\n", {
      status: 404,
      headers: { "Content-Type": "text/markdown; charset=utf-8", "X-Content-Type-Options": "nosniff" },
    });
  }
  const url = new URL(request.url);
  const studio = await getStudioProfile();
  const flags = studio.featureFlags;
  const docsEnabled = flags.docsEnabled !== false;
  const releasesEnabled = flags.releasesEnabled !== false;
  const wantsIndex = url.searchParams.has(SECTIONS_PARAM);
  const sectionId = url.searchParams.get(SECTION_PARAM);
  const budgetRaw = url.searchParams.get(BUDGET_PARAM);

  if (wantsIndex) {
    const index = buildSectionIndex(renderProject(project, [], [], { docsEnabled, releasesEnabled }));
    const body = JSON.stringify(
      {
        slug: project.slug,
        url: "/projects/" + project.slug + ".md",
        sections: index.map((entry) => ({ id: entry.id, title: entry.title, tokens: entry.tokens })),
        slicing: "GET " + "/projects/" + project.slug + ".md?section={id}&tokenBudget={n}",
      },
      null,
      2,
    );
    return new Response(body, {
      status: 200,
      headers: { ...markdownHeaders(body), "Content-Type": "application/json; charset=utf-8" },
    });
  }

  const [docs, releases] = await Promise.all([
    docsEnabled ? getPublicDocs(project.id) : Promise.resolve([]),
    releasesEnabled ? getPublicReleases(project.id) : Promise.resolve([]),
  ]);
  const full = renderProject(project, docs, releases, { docsEnabled, releasesEnabled });
  if (sectionId === null) return new Response(full, { status: 200, headers: markdownHeaders(full, 60) });

  const budget = budgetRaw === null ? null : Number.parseInt(budgetRaw, 10);
  if (budget !== null && (!Number.isFinite(budget) || budget < 1)) {
    return new Response(JSON.stringify({ error: { code: "invalid_token_budget", message: "tokenBudget must be a positive integer" } }) + "\n", {
      status: 422,
      headers: { "Content-Type": "application/json; charset=utf-8", "X-Content-Type-Options": "nosniff" },
    });
  }
  const sliced = sliceSection(full, sectionId, budget);
  if (sliced === null) {
    return new Response(JSON.stringify({ error: { code: "unknown_section", message: "no section with id " + sectionId } }) + "\n", {
      status: 404,
      headers: { "Content-Type": "application/json; charset=utf-8", "X-Content-Type-Options": "nosniff" },
    });
  }
  return new Response(sliced, { status: 200, headers: markdownHeaders(sliced, 60) });
}

/** The document a reader or an agent receives in full. */
function renderProject(
  project: {
    name: string; tagline: string; summary: string; descriptionMarkdown: string; status: string;
    stack: string[]; slug: string; updatedAt: Date; contentOrigin: "manual" | "github" | "demo";
    githubSyncedAt: Date | null; links: Array<{ label: string; href: string; kind?: string | undefined }>;
  },
  docs: { title: string; slug: string }[],
  releases: { version: string; releasedAt: Date; title: string }[],
  flags: { docsEnabled: boolean; releasesEnabled: boolean },
): string {
  const repository = project.links.find((link) => link.kind === "repo" || link.kind === "repository");
  const lines = [
    "# " + project.name,
    "",
    "> " + project.tagline,
    "",
    project.summary,
    "",
    project.descriptionMarkdown,
    "",
    "## Status",
    "",
    "- status: " + project.status,
    "- updated: " + project.updatedAt.toISOString().slice(0, 10),
    "- stack: " + project.stack.join(", "),
    "",
    "## Source",
    "",
    "- content origin: " + project.contentOrigin,
    "- repository: " + (repository?.href ?? "not recorded"),
    "- source synced: " + (project.githubSyncedAt?.toISOString().slice(0, 10) ?? "not synced"),
    "",
    ...(flags.docsEnabled ? [
      "## Documentation",
      "",
      ...docs.map((doc) => "- " + doc.title + " -> /projects/" + project.slug + "/docs/" + doc.slug),
      "",
    ] : []),
    ...(flags.releasesEnabled ? [
      "## Releases",
      "",
      ...releases.map((release) => "- " + release.version + " (" + release.releasedAt.toISOString().slice(0, 10) + "): " + release.title),
    ] : []),
  ];
  return lines.join("\n");
}
