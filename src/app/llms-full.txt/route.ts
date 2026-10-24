import { getPublicChangelog, getPublicDocs, getPublicReleases, getPublicRoadmap, listPublicProjects } from "@/lib/content/projects";
import { listPublicGuides } from "@/lib/content/guides";
import { getStudioProfile } from "@/lib/content/studio";
import { estimateTokens, markdownHeaders } from "@/lib/content/agent-surfaces";

export const dynamic = "force-dynamic";

/**
 * Complete public content as one markdown document ([AGT-3]).
 *
 * This is the "give the agent everything" surface: the studio profile, every
 * public project with its docs, releases and roadmap, the cross-project changelog
 * and the guides. The token estimate in the headers tells a client whether it
 * fits before it streams the body; `/llms.txt` is the cheap directory map.
 */
function iso(value: Date | number | null | undefined): string {
  if (value === null || value === undefined) return "unreleased";
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? "unreleased" : date.toISOString().slice(0, 10);
}

async function build(): Promise<string> {
  const [studio, projects, guides, changelog] = await Promise.all([
    getStudioProfile(),
    listPublicProjects(),
    listPublicGuides(),
    getPublicChangelog(50),
  ]);

  const out: string[] = [];
  out.push("# " + studio.studioName, "", "> " + studio.tagline, "", studio.heroSubheadline, "");
  out.push("## Studio", "", "- Primary domain: " + studio.primaryDomain, "- Support: " + studio.supportEmail, "- Locale: " + studio.locale, "");

  for (const project of projects) {
    const [docs, releases, roadmap] = await Promise.all([
      getPublicDocs(project.id),
      getPublicReleases(project.id),
      getPublicRoadmap(project.id),
    ]);
    out.push("## Project: " + project.name, "");
    out.push("- Slug: " + project.slug, "- Status: " + project.status, "- Visibility: " + project.visibility);
    out.push("- Tagline: " + project.tagline, "- Summary: " + project.summary);
    out.push("- Canonical: /projects/" + project.slug, "");
    if (project.descriptionMarkdown) out.push(project.descriptionMarkdown, "");
    if (docs.length > 0) {
      out.push("### Documentation", "");
      for (const doc of docs) {
        out.push("#### " + doc.title, "", "Canonical: /projects/" + project.slug + "/docs/" + doc.slug, "");
        if (doc.summary) out.push(doc.summary, "");
        if (doc.bodyMarkdown) out.push(doc.bodyMarkdown, "");
      }
    }
    if (releases.length > 0) {
      out.push("### Releases", "");
      for (const release of releases) {
        out.push("- " + release.version + " (" + iso(release.releasedAt) + "): " + release.title);
      }
      out.push("");
    }
    if (roadmap.length > 0) {
      out.push("### Roadmap", "");
      for (const item of roadmap) out.push("- [" + item.status + "] " + item.title + (item.description ? " - " + item.description : ""));
      out.push("");
    }
  }

  out.push("## Guides", "");
  for (const guide of guides) {
    out.push("### " + guide.title, "", guide.summary ?? "", "");
    if (guide.bodyMarkdown) out.push(guide.bodyMarkdown, "");
  }

  out.push("## Changelog", "");
  for (const entry of changelog) {
    out.push("- " + iso(entry.releasedAt) + " " + entry.projectName + " " + entry.version + ": " + entry.title);
  }
  const body = out.join("\n");
  out.push("", "---", "", "Total estimated tokens: " + estimateTokens(body), "");
  return out.join("\n");
}

export async function GET() {
  const text = await build();
  return new Response(text, { status: 200, headers: markdownHeaders(text, 300) });
}
