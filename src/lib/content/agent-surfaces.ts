import "server-only";

import { getStudioProfile } from "./studio";

/**
 * Shared plumbing for the agent-facing surfaces ([AGT-2]-[AGT-5]).
 *
 * Every machine-readable response carries the same headers so an agent can
 * budget its context before downloading: the media type, a token estimate, and a
 * cache directive. The estimate is the conventional ~4 characters per token,
 * rounded up, and is deliberately crude: it exists to stop an agent from pulling
 * a 200 KB bundle into a 32 K window, not to predict a billing number.
 */
export const AGENT_MARKDOWN_TYPE = "text/markdown; charset=utf-8";
export const AGENT_JSON_TYPE = "application/json; charset=utf-8";

/** A data-free refusal shared by every public machine-readable route. */
export function publicSiteNotFound(): Response {
  return new Response("Not found\n", {
    status: 404,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
}

export type PublicMachineFlag = "docsEnabled" | "roadmapEnabled" | "releasesEnabled";

/** Check the kill switch and an optional surface flag before reading public content. */
export async function guardPublicMachineRoute(flag?: PublicMachineFlag): Promise<Response | null> {
  const studio = await getStudioProfile();
  return studio.featureFlags.publicSiteEnabled === false || (flag !== undefined && studio.featureFlags[flag] === false)
    ? publicSiteNotFound()
    : null;
}

/** Rough token estimate: 4 characters per token, rounded up, never below 1. */
export function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

export function markdownHeaders(text: string, cacheSeconds = 60): Record<string, string> {
  return {
    "Content-Type": AGENT_MARKDOWN_TYPE,
    "X-Content-Type-Options": "nosniff",
    "X-Content-Token-Estimate": String(estimateTokens(text)),
    "Cache-Control": "public, max-age=0, s-maxage=" + cacheSeconds,
  };
}

export function jsonHeaders(body: unknown, cacheSeconds = 300): Record<string, string> {
  return {
    "Content-Type": AGENT_JSON_TYPE,
    "X-Content-Type-Options": "nosniff",
    "X-Content-Token-Estimate": String(estimateTokens(JSON.stringify(body))),
    "Cache-Control": "public, max-age=0, s-maxage=" + cacheSeconds,
  };
}
