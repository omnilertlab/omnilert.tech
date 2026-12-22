import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { buttonStyles } from "@/components/ui/button";
import { Section } from "@/components/ui/section";
import { getStudioProfile } from "@/lib/content/studio";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Shopify Competitor Price & Stock Delta Pilot — $149",
  description:
    "Done-for-you monitoring service by OmniLertLab: baseline up to 5 competitor Shopify stores and get delta-only price/stock alerts with before/after values. $149 one-time founding pilot, nothing to install.",
};

// Live Polar checkout for the $149 founding pilot (verified 2026-12-22:
// HTTP 200, $149 one-time, UTM parameters survive the redirect to Polar).
const CHECKOUT_URL =
  "https://buy.polar.sh/polar_cl_oXC2cjTysORA5o0JnTNkQhP89RmlXXybVhvIl3onqva";

const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"] as const;

function checkoutHref(searchParams: Record<string, string | string[] | undefined>): string {
  const url = new URL(CHECKOUT_URL);
  const defaults: Record<(typeof UTM_KEYS)[number], string> = {
    utm_source: "omnilert.tech",
    utm_medium: "referral",
    utm_campaign: "149-pilot",
    utm_content: "pilot-page",
    utm_term: "",
  };
  for (const key of UTM_KEYS) {
    const incoming = searchParams[key];
    const value = typeof incoming === "string" && incoming.length > 0 ? incoming : defaults[key];
    if (value) url.searchParams.set(key, value);
  }
  return url.toString();
}

const INCLUDED = [
  {
    title: "Baseline for up to 5 competitor stores",
    detail:
      "We snapshot the public catalogues of up to five competitor Shopify stores you name, so every later change has a before value to compare against.",
  },
  {
    title: "Delta-only alerts, with before/after",
    detail:
      "You are alerted only when something actually changes — price moves, stock-outs, restocks, new or removed products — each alert showing the previous and current values. Unchanged products are never re-sent.",
  },
  {
    title: "Delivered to Slack or email",
    detail:
      "Alerts and the delta report land where your team already works. This is a done-for-you monitoring service run by OmniLertLab, not software you operate.",
  },
  {
    title: "Nothing to install",
    detail:
      "No app, no theme change, no credentials for your store. We read public storefront data only; login-walled or CAPTCHA-protected sources are declined, not bypassed.",
  },
];

export default async function PilotPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const studio = await getStudioProfile();
  if (studio.featureFlags.publicSiteEnabled === false) notFound();
  const href = checkoutHref(await searchParams);

  return (
    <>
      <Section className="border-b border-border pt-14 md:pt-20">
        <p className="text-sm font-medium uppercase tracking-widest text-muted-foreground">
          Founding pilot · Done-for-you monitoring service
        </p>
        <h1 className="mt-5 max-w-3xl text-balance text-display-sm font-semibold text-foreground">
          Your competitor changed their prices this week. Did you notice?
        </h1>
        <p className="mt-6 max-w-prose text-lg leading-8 text-muted-foreground">
          OmniLertLab baselines up to 5 competitor Shopify stores and sends you delta-only
          price and stock alerts with before/after values, to Slack or email. Nothing to
          install, no dashboard to babysit — we run it, you read the changes that matter.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-4">
          <a href={href} className={buttonStyles("primary", "md")}>
            Start the $149 pilot
          </a>
          <p className="text-sm text-muted-foreground">
            $149 one-time founding pilot. Any usage beyond the pilot scope is quoted up
            front before you pay it — no surprise bills.
          </p>
        </div>
      </Section>

      <Section>
        <h2 className="text-heading-sm font-semibold tracking-tight text-foreground">
          What you get
        </h2>
        <div className="mt-8 border-t border-border">
          {INCLUDED.map((item) => (
            <article
              key={item.title}
              className="grid gap-3 border-b border-border py-7 sm:grid-cols-2 sm:gap-8"
            >
              <h3 className="text-lg font-semibold text-foreground">{item.title}</h3>
              <p className="text-base leading-7 text-muted-foreground">{item.detail}</p>
            </article>
          ))}
        </div>
      </Section>

      <Section className="border-t border-border">
        <div className="grid gap-10 md:grid-cols-2">
          <div>
            <h2 className="text-heading-sm font-semibold tracking-tight text-foreground">
              Price and refund terms, plainly
            </h2>
            <p className="mt-4 max-w-prose text-base leading-7 text-muted-foreground">
              The founding pilot is <strong className="text-foreground">$149 one-time</strong>,
              paid through Polar checkout. If your first delta report is not delivered within{" "}
              <strong className="text-foreground">5 business days after intake</strong>, you
              get a full refund. Ongoing monitoring after the pilot, extra stores, or other
              usage is quoted up front before any further payment.
            </p>
          </div>
          <div>
            <h2 className="text-heading-sm font-semibold tracking-tight text-foreground">
              Honest proof, no theatre
            </h2>
            <p className="mt-4 max-w-prose text-base leading-7 text-muted-foreground">
              This is a new founding offer, so there are no testimonials to show you. What we
              have tested: 3 live Shopify stores baselined, a forced price change produced
              exactly 1 delta record, and an identical rerun produced 0 — unchanged records
              are never re-emitted. The same delta pattern runs in our public World Bank
              Procurement MCP on the Apify Store.
            </p>
          </div>
        </div>
        <div className="mt-10 flex flex-wrap items-center gap-4">
          <a href={href} className={buttonStyles("primary", "md")}>
            Start the $149 pilot
          </a>
          <a
            href={"mailto:" + studio.supportEmail + "?subject=Shopify%20pilot%20question"}
            className={buttonStyles("ghost", "md")}
          >
            Ask a question first
          </a>
        </div>
        <p className="mt-8 max-w-prose text-sm leading-6 text-muted-foreground">
          Made and operated by {studio.studioName} — this page, the pilot, and the checkout
          are ours; we disclose that affiliation wherever this offer is listed. This is a
          done-for-you monitoring service, not an autonomous AI agent and not an app you
          install. We only read public storefront data and never bypass logins or CAPTCHAs.
        </p>
      </Section>
    </>
  );
}
