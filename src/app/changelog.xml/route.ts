import { getPublicChangelog } from "@/lib/content/projects";
import { getConfig } from "@/lib/config";
import { getStudioProfile } from "@/lib/content/studio";

export const dynamic = "force-dynamic";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/\x27/g, "&apos;");
}

async function build(): Promise<string> {
  const [entries, studio] = await Promise.all([getPublicChangelog(50), getStudioProfile()]);
  const base = getConfig().raw.APP_BASE_URL;
  const items = entries.map((entry) => {
    const link = base + "/projects/" + entry.projectSlug + "/changelog#" + entry.version;
    return [
      "    <item>",
      "      <title>" + escapeXml(entry.projectName + " " + entry.version + " - " + entry.title) + "</title>",
      "      <link>" + escapeXml(link) + "</link>",
      "      <guid isPermaLink=\"false\">" + escapeXml(entry.id) + "</guid>",
      "      <pubDate>" + entry.releasedAt.toUTCString() + "</pubDate>",
      "      <description>" + escapeXml(entry.added.join(" / ")) + "</description>",
      "    </item>",
    ].join("\n");
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0">',
    "  <channel>",
    "    <title>" + escapeXml(studio.studioName + " changelog") + "</title>",
    "    <link>" + escapeXml(base + "/changelog") + "</link>",
    "    <description>" + escapeXml(studio.tagline) + "</description>",
    "    <language>en</language>",
    ...items,
    "  </channel>",
    "</rss>",
  ].join("\n");
}

export async function GET() {
  return new Response(await build(), {
    status: 200,
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=0, s-maxage=300",
    },
  });
}
