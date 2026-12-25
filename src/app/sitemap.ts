import type { MetadataRoute } from "next";
import { getPublicDocs, listPublicProjects } from "@/lib/content/projects";
import { listPublicGuides } from "@/lib/content/guides";
import { getPublicDivisions, getPublicBaseUrl, getStudioProfile } from "@/lib/content/studio";
import { absoluteSiteUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const studio = await getStudioProfile();
  if (studio.featureFlags.publicSiteEnabled === false) return [];
  const flags = studio.featureFlags;
  const baseUrl = await getPublicBaseUrl();
  const [divisions, allProjects, guides] = await Promise.all([
    getPublicDivisions(),
    listPublicProjects({ excludeDemo: true, docsEnabled: false, releasesEnabled: false }),
    flags.docsEnabled !== false ? listPublicGuides() : Promise.resolve([]),
  ]);

  // Search engines must never discover demo fixtures, even when an operator has
  // opted into displaying them in a development environment.
  const projects = allProjects.filter((project) => project.contentOrigin !== "demo");
  const docsByProject = flags.docsEnabled !== false
    ? await Promise.all(projects.map((project) => getPublicDocs(project.id)))
    : [];
  const entries: MetadataRoute.Sitemap = [];
  const seen = new Set<string>();
  const add = (path: string, details: Omit<MetadataRoute.Sitemap[number], "url"> = {}): void => {
    const url = absoluteSiteUrl(baseUrl, path);
    if (seen.has(url)) return;
    seen.add(url);
    entries.push({ url, ...details });
  };

  add("/", { changeFrequency: "daily", priority: 1 });
  // AD-84: /about is the primary entity page for the founder name.
  add("/about", { changeFrequency: "monthly", priority: 0.8 });
  add("/pilot", { changeFrequency: "weekly", priority: 0.8 });
  add("/pilot/sample", { changeFrequency: "monthly", priority: 0.7 });
  add("/mcp-pilot", { changeFrequency: "weekly", priority: 0.8 });
  add("/world-bank-tender-delta", { changeFrequency: "weekly", priority: 0.8 });
  // /pilot/intake stays out of the sitemap: it is noindex and post-payment only.
  add("/projects", { changeFrequency: "weekly", priority: 0.9 });
  add("/ecosystem", { changeFrequency: "weekly", priority: 0.6 });
  add("/status", { changeFrequency: "daily", priority: 0.5 });
  add("/privacy", { changeFrequency: "yearly", priority: 0.3 });
  add("/terms", { changeFrequency: "yearly", priority: 0.3 });
  add("/accessibility", { changeFrequency: "yearly", priority: 0.3 });
  add("/disclosures", { changeFrequency: "yearly", priority: 0.3 });
  add("/tools/stack-explorer", { changeFrequency: "monthly", priority: 0.5 });

  if (flags.roadmapEnabled !== false) add("/roadmap", { changeFrequency: "weekly", priority: 0.7 });
  if (flags.releasesEnabled !== false) add("/changelog", { changeFrequency: "weekly", priority: 0.7 });
  if (flags.docsEnabled !== false) {
    add("/docs", { changeFrequency: "weekly", priority: 0.8 });
    add("/docs/api", { changeFrequency: "monthly", priority: 0.7 });
    for (const guide of guides) {
      // /docs/api is owned by the static API reference, not the guide dynamic segment.
      if (guide.slug === "api") continue;
      add("/docs/" + encodeURIComponent(guide.slug), { changeFrequency: "monthly", priority: 0.6 });
    }
  }

  for (const division of divisions) {
    add("/division/" + encodeURIComponent(division.slug), { changeFrequency: "weekly", priority: 0.6 });
  }

  for (const [index, project] of projects.entries()) {
    const projectPath = "/projects/" + encodeURIComponent(project.slug);
    add(projectPath, { changeFrequency: "weekly", priority: 0.9, lastModified: project.updatedAt });
    if (flags.releasesEnabled !== false) {
      add(projectPath + "/changelog", { changeFrequency: "weekly", priority: 0.5, lastModified: project.updatedAt });
    }
    if (flags.docsEnabled !== false) {
      for (const doc of docsByProject[index] ?? []) {
        add(projectPath + "/docs/" + encodeURIComponent(doc.slug), {
          changeFrequency: "monthly",
          priority: 0.6,
          lastModified: doc.updatedAt,
        });
      }
    }
  }

  return entries;
}
