import type { MetadataRoute } from "next";
import { getConfig } from "@/lib/config";
import { listPublicProjects } from "@/lib/content/projects";
import { listPublicGuides } from "@/lib/content/guides";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const config = getConfig();
  const base = config.raw.APP_BASE_URL;
  const [projects, guides] = await Promise.all([listPublicProjects(), listPublicGuides()]);
  const staticRoutes = [
    "",
    "/projects",
    "/roadmap",
    "/changelog",
    "/ecosystem",
    "/docs",
    "/status",
    "/search",
    "/about",
    "/privacy",
    "/privacy/my-data",
    "/terms",
    "/accessibility",
    "/disclosures",
    "/tools/stack-explorer",
  ];
  const entries: MetadataRoute.Sitemap = staticRoutes.map((route) => ({
    url: base + route,
    changeFrequency: route === "" || route === "/changelog" ? "daily" : "weekly",
    priority: route === "" ? 1 : 0.6,
  }));
  for (const project of projects) {
    entries.push({ url: base + "/projects/" + project.slug, changeFrequency: "weekly", priority: 0.9 });
    entries.push({ url: base + "/projects/" + project.slug + "/changelog", changeFrequency: "weekly", priority: 0.5 });
  }
  for (const guide of guides) {
    entries.push({ url: base + "/docs/" + guide.slug, changeFrequency: "monthly", priority: 0.6 });
  }
  return entries;
}
