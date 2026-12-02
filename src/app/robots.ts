import type { MetadataRoute } from "next";
import { buildRobots } from "@/lib/seo";
import { getPublicBaseUrl, getStudioProfile } from "@/lib/content/studio";

export const dynamic = "force-dynamic";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const studio = await getStudioProfile();
  if (studio.featureFlags.publicSiteEnabled === false) {
    return { rules: [{ userAgent: '*', disallow: '/' }] };
  }
  return buildRobots(await getPublicBaseUrl());
}
