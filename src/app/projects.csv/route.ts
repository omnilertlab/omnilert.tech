import { listPublicProjects } from "@/lib/content/projects";

export const dynamic = "force-dynamic";

/**
 * Quote a CSV field, doubling embedded quotes ([PUB-6] export), and neutralise
 * spreadsheet formula injection ([PRJ-17]): a cell that begins with a formula
 * trigger is prefixed so a spreadsheet keeps it as text instead of evaluating it.
 */
function field(value: string | number | boolean): string {
  const text = String(value);
  const safe = /^[=+\-@\t\r]/.test(text) ? "'" + text : text;
  return /[",\n]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe;
}

/**
 * CSV export of the project index ([PUB-6]). The column order is stable so a
 * spreadsheet formula written against it keeps working across releases.
 */
export async function GET() {
  const projects = await listPublicProjects();
  const header = ["slug", "name", "status", "featured", "stars", "forks", "open_issues", "stack", "tags", "canonical"];
  const rows = projects.map((project) => [
    project.slug,
    project.name,
    project.status,
    project.featured,
    project.stars,
    project.forks,
    project.openIssues,
    project.stack.join(" "),
    project.tags.join(" "),
    "/projects/" + project.slug,
  ]);
  const csv = [header, ...rows].map((row) => row.map(field).join(",")).join("\r\n") + "\r\n";
  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": 'attachment; filename="projects.csv"',
      "Cache-Control": "public, max-age=0, s-maxage=60",
    },
  });
}
