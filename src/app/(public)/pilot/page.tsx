import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { buttonStyles } from "@/components/ui/button";
import { Section } from "@/components/ui/section";
import { getStudioProfile } from "@/lib/content/studio";

export const dynamic = "force-dynamic";

const PILOT_TITLE = "Done-for-You Competitor Baseline + First Delta Report — $149";
const PILOT_DESCRIPTION =
  "Done-for-you, human-verified whole-catalogue baseline across the competitor Shopify stores you name, plus your first delta report with before/after values. $149 one-time, not an alerts subscription, nothing to install.";

export const metadata: Metadata = {
  title: PILOT_TITLE,
  description: PILOT_DESCRIPTION,
  alternates: { canonical: "https://omnilert.tech/pilot" },
  openGraph: {
    title: PILOT_TITLE,
    description: PILOT_DESCRIPTION,
    url: "https://omnilert.tech/pilot",
    siteName: "OmniLertLab",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: PILOT_TITLE,
    description: PILOT_DESCRIPTION,
  },
};

const PILOT_FAQ = [
  {
    question: "Do I need to install anything?",
    answer:
      "No. There is no app, theme change, or store credential involved. You name up to five competitor Shopify stores and OmniLertLab reads public storefront data only.",
  },
  {
    question: "Is the $149 pilot a subscription?",
    answer:
      "No. It is a one-time done-for-you baseline plus first delta report. Ongoing checks or extra stores are quoted up front before any further payment.",
  },
  {
    question: "What if my first delta report is not delivered?",
    answer:
      "If your first delta report is not delivered within 5 business days after intake, you get a full refund. If a store you name is blocked or is not on Shopify, you can swap it or take a full refund.",
  },
] as const;

// Structured data mirrors only what is visible on this page: the $149
// one-time price, the refund terms, and the FAQ below. No ratings or
// reviews are claimed, and there is no shipping for a digital report.
const PILOT_JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Product",
      "@id": "https://omnilert.tech/pilot#product",
      name: "Done-for-You Competitor Baseline + First Delta Report",
      description: PILOT_DESCRIPTION,
      url: "https://omnilert.tech/pilot",
      brand: { "@type": "Brand", name: "OmniLertLab" },
      offers: {
        "@type": "Offer",
        url: "https://omnilert.tech/pilot",
        price: "149",
        priceCurrency: "USD",
        availability: "https://schema.org/InStock",
        itemCondition: "https://schema.org/NewCondition",
      },
    },
    {
      "@type": "FAQPage",
      "@id": "https://omnilert.tech/pilot#faq",
      mainEntity: PILOT_FAQ.map((item) => ({
        "@type": "Question",
        name: item.question,
        acceptedAnswer: { "@type": "Answer", text: item.answer },
      })),
    },
  ],
};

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
    title: "Human-verified whole-catalogue baseline",
    detail:
      "We baseline the whole public catalogue — every product and variant — of up to five competitor Shopify stores you name, and a human checks the result before it reaches you. No URL pasting into a tool, no CSV to clean up: you name the stores, we do the work.",
  },
  {
    title: "Your first delta report, before/after on every row",
    detail:
      "Same day whenever the named stores are reachable, and within 5 business days of intake at the latest, you get a report of what actually changed since baseline — price moves, stock-outs, restocks, new or removed variants — each row showing the previous and current values. Unchanged products are never re-sent, and silence means checked-and-unchanged, not unchecked.",
  },
  {
    title: "Not an alerts subscription",
    detail:
      "This is a one-off done-for-you baseline plus first delta report, run by OmniLertLab — not software you operate and not another alerts feed to babysit. If you want ongoing checks after the pilot, that is quoted up front before any further payment.",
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
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(PILOT_JSON_LD) }}
      />
      <Section className="border-b border-border pb-14 pt-8 md:pb-16 md:pt-12">
        <p className="text-sm font-medium uppercase tracking-widest text-muted-foreground">
          Founding pilot · Done-for-you, human-verified
        </p>
        <h1 className="mt-4 max-w-4xl text-balance text-3xl font-semibold tracking-tight text-foreground md:text-6xl">
          Know exactly what your competitors sell, charge, and have in stock — without doing the spreadsheet yourself.
        </h1>
        <p className="mt-4 max-w-prose text-base leading-7 text-muted-foreground sm:text-lg sm:leading-8">
          Name up to 5 competitor Shopify stores. OmniLertLab builds a human-verified
          whole-catalogue baseline for each, then delivers your first delta report with
          before/after values. No URL pasting, no CSV, nothing to install — and explicitly
          not an alerts subscription.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-4">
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
              get a full refund. If a store you name is blocked or is not on Shopify, you can
              swap it or take a full refund. Ongoing checks after the pilot, extra stores, or other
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
              are never re-emitted. See the labelled sample report below for the exact
              fulfilment format — including an honest zero-change check — before you pay.
            </p>
          </div>
        </div>
      </Section>

      <Section className="border-t border-border">
        <h2 className="text-heading-sm font-semibold tracking-tight text-foreground">
          See the format before you pay
        </h2>
        <p className="mt-4 max-w-prose text-base leading-7 text-muted-foreground">
          Our labelled sample report (public stores, 22 December 2026, not a customer
          report) shows exactly what a paid report looks like — coverage counts,
          price-cut and stock-out rows with real values, and an honest zero-change
          result when nothing moved. No invented savings, no fake customer.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-4">
          <a href="/pilot/sample" className={buttonStyles("ghost", "md")}>
            Read the sample report
          </a>
          <a href="/pilot/intake" className={buttonStyles("ghost", "md")}>
            Already paid? Send your intake
          </a>
        </div>
        <p className="mt-6 max-w-prose text-base leading-7 text-muted-foreground">
          After checkout, we email you the intake link — or use “Already paid? Send
          your intake” above straight away: name your store and up to five competitor
          stores, and where the report should go (email, or Slack workspace and
          channel). That is the whole setup — about two minutes.
        </p>
      </Section>

      <Section className="border-t border-border">
        <h2 className="text-heading-sm font-semibold tracking-tight text-foreground">
          Frequently asked questions
        </h2>
        <div className="mt-8 border-t border-border">
          {PILOT_FAQ.map((item) => (
            <article key={item.question} className="border-b border-border py-7">
              <h3 className="text-lg font-semibold text-foreground">{item.question}</h3>
              <p className="mt-2 max-w-prose text-base leading-7 text-muted-foreground">
                {item.answer}
              </p>
            </article>
          ))}
        </div>
      </Section>
      <Section className="border-t border-border">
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
          <a href="/mcp-pilot?utm_source=omnilert.tech&utm_medium=referral&utm_campaign=mcp-pilot-499&utm_content=pilot-footer" className={buttonStyles("ghost", "md")}>Building an API? $499 MCP pilot</a>
        </div>
        <p className="mt-8 max-w-prose text-sm leading-6 text-muted-foreground">
          Made and operated by {studio.studioName} — this page, the pilot, and the checkout
          are ours; we disclose that affiliation wherever this offer is listed. This is a
          done-for-you baseline and report service, not an autonomous AI agent and not an app you
          install. We only read public storefront data and never bypass logins or CAPTCHAs.
        </p>
      </Section>
    </>
  );
}
