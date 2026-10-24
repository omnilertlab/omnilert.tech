import type { MetadataRoute } from "next";
import { getConfig } from "@/lib/config";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  const config = getConfig();
  const base = config.raw.APP_BASE_URL;
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: ["/admin", "/api/", "/login", "/preview"] },
    ],
    sitemap: base + "/sitemap.xml",
    host: base,
  };
}
