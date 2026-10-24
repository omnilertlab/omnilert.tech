import { GET as getProjectMarkdown } from "@/app/projects/[slug].md/route";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const slug = url.searchParams.get("slug") || request.headers.get("x-project-slug") || "";
  return getProjectMarkdown(request, { params: Promise.resolve({ slug }) });
}
