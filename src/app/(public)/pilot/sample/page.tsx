import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { buttonStyles } from "@/components/ui/button";
import { Section } from "@/components/ui/section";
import { getStudioProfile } from "@/lib/content/studio";

const SAMPLE_TITLE = "Sample competitor delta report — OmniLertLab $149 pilot";
const SAMPLE_DESCRIPTION =
  "Labelled sample of the OmniLertLab done-for-you competitor baseline and first delta report: real public-store values, honest zero-change check, no customer and no savings claim.";

export const metadata: Metadata = {
  title: SAMPLE_TITLE,
  description: SAMPLE_DESCRIPTION,
  alternates: { canonical: "https://omnilert.tech/pilot/sample" },
  openGraph: {
    title: SAMPLE_TITLE,
    description: SAMPLE_DESCRIPTION,
    url: "https://omnilert.tech/pilot/sample",
    siteName: "OmniLertLab",
    type: "article",
  },
  twitter: {
    card: "summary_large_image",
    title: SAMPLE_TITLE,
    description: SAMPLE_DESCRIPTION,
  },
};

const PRICE_CUTS: ReadonlyArray<readonly [string, string, string, string]> = [
  ["snowehome.com", "Final Sale Blush Sheet Set — Percale / California King", "$302.00", "$151.00"],
  ["snowehome.com", "Final Sale Blush Sheet Set — Percale / Full", "$247.00", "$123.50"],
  ["ettitude.com", "Luxe Bamboo Solid Rug — 7x9' / Natural", "$2,400.00", "$799.00"],
  ["ettitude.com", "Luxe Bamboo Solid Rug — 5x7' / Natural", "$1,700.00", "$499.00"],
  ["brooklinen.com", "Washed European Linen Core Sheet Set (Last Call) — Oxford Stripe in Avocado / Cali King", "$429.00", "$257.40"],
];

const STOCK_OUTS: ReadonlyArray<readonly [string, string, string]> = [
  ["snowehome.com", "Classic Cotton Bath Mat — Slate Blue", "$35.00"],
  ["snowehome.com", "Classic Cotton Hand Towel — Slate Blue", "$24.00"],
  ["ettitude.com", "Bamboo Waffle Hair Towel — Slate Grey / One Size", "$65.00"],
  ["ettitude.com", "Luxe Bamboo Pillowcase Set — King", "$120.00"],
  ["brooklinen.com", "Mulberry Silk Eyemask — Blush", "$35.00"],
];

const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"] as const;

function pilotHref(searchParams: Record<string, string | string[] | undefined>): string {
  const params = new URLSearchParams({
    utm_source: "omnilert.tech",
    utm_medium: "referral",
    utm_campaign: "149-pilot",
    utm_content: "pilot-sample",
  });
  for (const key of UTM_KEYS) {
    const incoming = searchParams[key];
    const value = Array.isArray(incoming) ? incoming[0] : incoming;
    if (value) params.set(key, value);
  }
  return "/pilot?" + params.toString();
}

export default async function PilotSamplePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const studio = await getStudioProfile();
  if (studio.featureFlags.publicSiteEnabled === false) notFound();
  const href = pilotHref(await searchParams);

  return (
    <Section className="border-b border-border pt-14 md:pt-20">
      <p className="text-sm font-medium uppercase tracking-widest text-muted-foreground">
        Sample report · 22 December 2026 · Not a customer report
      </p>
      <h1 className="mt-5 max-w-3xl text-balance text-display-sm font-semibold text-foreground">
        What your first delta report looks like
      </h1>
      <p className="mt-6 max-w-prose text-lg leading-8 text-muted-foreground">
        Public stores only, checked 22 December 2026 by the same engine used for paid
        fulfilment (public catalogue feed, variant-level price and availability). No
        customer, no savings claim. A paid report covers the competitor stores you name,
        in exactly this format, after a human-verified whole-catalogue baseline.
      </p>
      <h2 className="mt-10 text-heading-sm font-semibold tracking-tight text-foreground">
        What changed since the last check
      </h2>
      <p className="mt-4 max-w-prose text-base leading-7 text-muted-foreground">
        Baseline 22 December 2026 00:52 UTC to this check. Snowe Home: 333 variants,
        Ettitude: 484 variants. <strong className="text-foreground">Price changes: 0.
        Stock-outs: 0. Restocks: 0. New/removed variants: 0.</strong> Silence means
        checked-and-unchanged, not unchecked — we label a zero-change check honestly
        rather than inventing rows.
      </p>
      <h2 className="mt-10 text-heading-sm font-semibold tracking-tight text-foreground">
        Price cuts currently live (real values at check time)
      </h2>
      <p className="mt-4 max-w-prose text-base leading-7 text-muted-foreground">
        These cuts were already live at baseline, so they are shown as current-state
        rows, not as new changes.
      </p>
      <ul className="mt-4 max-w-prose list-disc space-y-2 pl-6 text-base leading-7 text-muted-foreground">
        {PRICE_CUTS.map(([store, item, was, now]) => (
          <li key={store + item}>{store} — {item}: was {was}, now {now}, in stock.</li>
        ))}
      </ul>
      <h2 className="mt-10 text-heading-sm font-semibold tracking-tight text-foreground">
        Stock-outs currently live
      </h2>
      <ul className="mt-4 max-w-prose list-disc space-y-2 pl-6 text-base leading-7 text-muted-foreground">
        {STOCK_OUTS.map(([store, item, price]) => (
          <li key={store + item}>{store} — {item}: {price}, sold out.</li>
        ))}
      </ul>
      <h2 className="mt-10 text-heading-sm font-semibold tracking-tight text-foreground">
        Coverage this check
      </h2>
      <p className="mt-4 max-w-prose text-base leading-7 text-muted-foreground">
        snowehome.com 69 products / 333 variants / 233 available · ettitude.com 189 /
        484 / 395 · brooklinen.com 507 / 5,773 / 4,760. Total 6,590 variants checked.
        When a change does occur, its row shows the previous value from the prior check
        next to the current one — before/after on every row.
      </p>
      <div className="mt-10 flex flex-wrap items-center gap-4">
        <a href={href} className={buttonStyles("primary", "md")}>
          Start the $149 pilot
        </a>
        <a href="/pilot/intake" className={buttonStyles("ghost", "md")}>
          Already paid? Send your intake
        </a>
      </div>
      <p className="mt-8 max-w-prose text-sm leading-6 text-muted-foreground">
        $149 one-off founding pilot: human-verified whole-catalogue baseline of the
        competitor stores you name, first delta report within 5 business days of intake,
        refund if a named store is blocked or not on Shopify. Not an alerts subscription.
        Made and operated by {studio.studioName}.
      </p>
    </Section>
  );
}
