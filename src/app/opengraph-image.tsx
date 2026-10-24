import { ImageResponse } from "next/og";
import { getStudioProfile } from "@/lib/content/studio";
import { OG_THEME } from "@/lib/brand/og-theme";

export const size = OG_THEME.size;
export const contentType = "image/png";
export const alt = "Studio";

export default async function OpenGraphImage() {
  const studio = await getStudioProfile();
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          width: "100%",
          height: "100%",
          padding: "72px",
          background: OG_THEME.background,
          color: OG_THEME.foreground,
          fontFamily: OG_THEME.fontFamily,
        }}
      >
        <div style={{ fontSize: 28, letterSpacing: 8, textTransform: "uppercase", color: OG_THEME.muted }}>{studio.studioName}</div>
        <div style={{ marginTop: 32, fontSize: 84, fontWeight: 600, letterSpacing: -2 }}>{studio.tagline}</div>
        <div style={{ marginTop: 28, fontSize: 30, color: OG_THEME.muted }}>{studio.heroSubheadline}</div>
      </div>
    ),
    { ...size },
  );
}
