import { ImageResponse } from "next/og";
import { getPublicProject } from "@/lib/content/projects";
import { getStudioProfile } from "@/lib/content/studio";
import { OG_THEME } from "@/lib/brand/og-theme";

export const size = OG_THEME.size;
export const contentType = "image/png";
export const alt = "Project card";

interface ImageProps { params: Promise<{ slug: string }>; }

export default async function OpenGraphImage({ params }: ImageProps) {
  const { slug } = await params;
  const [project, studio] = await Promise.all([getPublicProject(slug), getStudioProfile()]);
  const name = project?.name ?? studio.studioName;
  const tagline = project?.tagline ?? studio.tagline;
  const status = project?.status ?? "studio";

  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: "100%",
          height: "100%",
          padding: "72px",
          background: OG_THEME.background,
          color: OG_THEME.foreground,
          fontFamily: OG_THEME.fontFamily,
        }}
      >
        <div style={{ display: "flex", fontSize: 24, letterSpacing: 6, textTransform: "uppercase", color: OG_THEME.muted }}>
          {studio.studioName}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <div style={{ display: "flex", fontSize: 88, fontWeight: 600, letterSpacing: -2 }}>{name}</div>
          <div style={{ display: "flex", fontSize: 32, color: OG_THEME.muted, maxWidth: 900 }}>{tagline}</div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 24, color: OG_THEME.muted }}>
          <span>{status}</span>
          <span>{project ? "health " + project.healthScore : "atelier"}</span>
        </div>
      </div>
    ),
    { ...size },
  );
}
