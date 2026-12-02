import { getPublicReleases, listPublicProjects, type ProjectRelease } from "@/lib/content/projects";
import { getStudioProfile, getPublicBaseUrl } from "@/lib/content/studio";
import { absoluteSiteUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";

interface FeedEntry extends ProjectRelease {
  projectSlug: string;
  projectName: string;
}

function escapeXml(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/\x27/g, "&apos;");
}

async function build(): Promise<string> {
  const [studio, allProjects] = await Promise.all([getStudioProfile(), listPublicProjects()]);
  const projects = allProjects.filter((project) => project.contentOrigin !== "demo");
  const releasesByProject = await Promise.all(projects.map(async (project) => ({
    project,
    releases: await getPublicReleases(project.id),
  })));
  const entries: FeedEntry[] = releasesByProject
    .flatMap(({ project, releases }) => releases.map((release) => ({
      ...release,
      projectSlug: project.slug,
      projectName: project.name,
    })))
    .sort((a, b) => b.releasedAt.getTime() - a.releasedAt.getTime() || a.projectSlug.localeCompare(b.projectSlug))
    .slice(0, 50);
  const base = await getPublicBaseUrl();
  const items = entries.map((entry) => {
    const projectPath = "/projects/" + encodeURIComponent(entry.projectSlug);
    const link = absoluteSiteUrl(base, projectPath + "/changelog#" + encodeURIComponent(entry.version));
    return [
      "    <item>",
      "      <title>" + escapeXml(entry.projectName + " " + entry.version + " - " + entry.title) + "</title>",
      "      <link>" + escapeXml(link) + "</link>",
      "      <guid isPermaLink=\"true\">" + escapeXml(link) + "</guid>",
      "      <pubDate>" + entry.releasedAt.toUTCString() + "</pubDate>",
      "      <description>" + escapeXml(entry.added.join(" / ")) + "</description>",
      "    </item>",
    ].join("\n");
  });
  const channel = [
    "  <channel>",
    "    <title>" + escapeXml(studio.studioName + " changelog") + "</title>",
    "    <link>" + escapeXml(absoluteSiteUrl(base, "/changelog")) + "</link>",
    "    <description>" + escapeXml(studio.tagline) + "</description>",
    "    <language>" + escapeXml(studio.locale) + "</language>",
    "    <dc:creator>" + escapeXml(studio.founderName) + "</dc:creator>",
    ...(entries[0] ? ["    <lastBuildDate>" + entries[0].releasedAt.toUTCString() + "</lastBuildDate>"] : []),
    ...items,
    "  </channel>",
  ];
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/">',
    ...channel,
    "</rss>",
  ].join("\n");
}

export async function GET() {
  const studio = await getStudioProfile();
  if (studio.featureFlags.publicSiteEnabled === false || studio.featureFlags.releasesEnabled === false) {
    return new Response("Not found\n", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" },
    });
  }
  return new Response(await build(), {
    status: 200,
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=0, s-maxage=300",
    },
  });
}
