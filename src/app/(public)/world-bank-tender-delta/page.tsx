import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { buttonStyles } from "@/components/ui/button";
import { Section } from "@/components/ui/section";
import { getStudioProfile } from "@/lib/content/studio";
import { WorldBankTenderDeltaLeadForm } from "./lead-form";

export const dynamic = "force-dynamic";

const TITLE = "World Bank tender delta — new notices since your last pull, with project budgets";
const DESCRIPTION =
  "Only the World Bank tenders that are new since your last pull, each enriched with its parent project budget, in CSV/JSON. $1.90 per 1,000 enriched notices. Free sample download.";
const UTM = "utm_source=sample-delta&utm_medium=landing&utm_campaign=fix04-first-user";
const STORE_URL = "https://apify.com/omnilertlab/world-bank-procurement-mcp?" + UTM;

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "https://omnilert.tech/world-bank-tender-delta" },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "https://omnilert.tech/world-bank-tender-delta",
    siteName: "OmniLertLab",
    type: "website",
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

function utmValue(
  params: Record<string, string | string[] | undefined>,
  key: string,
  fallback: string,
): string {
  const value = params[key];
  return typeof value === "string" && value ? value.slice(0, 80) : fallback;
}

export default async function WorldBankTenderDeltaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const studio = await getStudioProfile();
  if (studio.featureFlags.publicSiteEnabled === false) notFound();
  const params = await searchParams;

  return (
    <>
      <Section className="border-b border-border pt-14 md:pt-20">
        <p className="text-sm font-medium uppercase tracking-widest text-muted-foreground">
          World Bank Tender Delta
        </p>
        <h1 className="mt-5 max-w-3xl text-balance text-display-sm font-semibold text-foreground">
          Only the World Bank tenders that are new since your last pull.
        </h1>
        <p className="mt-6 max-w-prose text-lg leading-8 text-muted-foreground">
          Each notice enriched with its parent project budget, in CSV/JSON your agent or n8n flow
          can consume. $1.90 per 1,000 enriched notices.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-4">
          <a href={"/sample-delta-v2.csv?" + UTM} className={buttonStyles("primary", "md")}>
            Download the free sample (CSV)
          </a>
          <a href={"/sample-delta-v2.json?" + UTM} className="text-sm font-semibold text-foreground underline">
            JSON version
          </a>
        </div>
        <p className="mt-4 max-w-prose text-sm leading-6 text-muted-foreground">
          Sample assembled from public World Bank APIs (not Actor output; field names differ).
          Project budget is the parent project&apos;s total commitment, not the notice or contract
          value.
        </p>
        <p className="mt-2 max-w-prose text-sm leading-6 text-muted-foreground">
          19 open India notices, all submission deadlines after 2026-12-24, generated
          2026-12-24. World Bank procurement notices only. The sample is a dated, frozen file, not
          a live feed.
        </p>
      </Section>

      <Section>
        <h2 className="text-heading-sm font-semibold tracking-tight text-foreground">
          Want this for your country/sector slice?
        </h2>
        <WorldBankTenderDeltaLeadForm
          utmSource={utmValue(params, "utm_source", "sample-delta")}
          utmMedium={utmValue(params, "utm_medium", "landing")}
          utmCampaign={utmValue(params, "utm_campaign", "fix04-first-user")}
        />
        <p className="mt-8 max-w-prose text-base leading-7 text-muted-foreground">
          Prefer to run it yourself on a schedule?{" "}
          <a href={STORE_URL} className="font-semibold text-foreground underline">
            Run the Actor on Apify
          </a>{" "}
          — $1.90 per 1,000 enriched notices ($0.0014 notice + $0.0005 enrichment, $0.00005
          start). Delta state means seen notices are not re-charged.
        </p>
        <p className="mt-8 max-w-prose text-sm leading-6 text-muted-foreground">
          Made and operated by {studio.studioName} — this page and the Actor are ours; we disclose
          that affiliation wherever this offer is listed. No customers or testimonials are claimed
          for this offer yet.
        </p>
      </Section>
    </>
  );
}
