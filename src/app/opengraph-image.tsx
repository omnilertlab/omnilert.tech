import { ImageResponse } from "next/og";
import { notFound } from "next/navigation";
import { getStudioProfile } from "@/lib/content/studio";
import { OG_THEME } from "@/lib/brand/og-theme";

export const size = OG_THEME.size;
export const contentType = "image/png";
export const alt = "Founder-led software engineering workbench";

export default async function OpenGraphImage() {
  const studio = await getStudioProfile();
  if (studio.featureFlags.publicSiteEnabled === false) notFound();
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
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 24, color: OG_THEME.muted }}>
          <span>{studio.studioName}</span>
          <span>{studio.primaryDomain}</span>
        </div>
        <div style={{ display: "flex", alignItems: "stretch" }}>
          <div style={{ display: "flex", width: 8, background: OG_THEME.accent }} />
          <div style={{ display: "flex", flexDirection: "column", marginLeft: 36 }}>
            <div style={{ display: "flex", alignItems: "baseline", fontSize: 26, color: OG_THEME.muted }}>
              <span>{studio.founderName}</span>
              <span style={{ marginLeft: 8 }}>/ {studio.founderRole}</span>
            </div>
            <div style={{ marginTop: 24, maxWidth: 980, fontSize: 76, fontWeight: 600, letterSpacing: -2, lineHeight: 1.08 }}>
              {studio.heroHeadline}
            </div>
          </div>
        </div>
        <div style={{ display: "flex", borderTop: "1px solid " + OG_THEME.line, paddingTop: 24, fontSize: 25, lineHeight: 1.35, color: OG_THEME.muted }}>
          {studio.tagline}
        </div>
      </div>
    ),
    { ...size },
  );
}
