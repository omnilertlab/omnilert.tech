import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { buttonStyles } from "@/components/ui/button";
import { Section } from "@/components/ui/section";
import { getStudioProfile } from "@/lib/content/studio";
import { McpPilotLeadForm } from "./lead-form";

export const dynamic = "force-dynamic";

const TITLE = "Your API as an MCP Server in 5 Business Days — $499 Founding Pilot";
const DESCRIPTION =
  "OmniLertLab builds one read-only MCP server for your existing documented API: up to 5 tools, schema-validated, tested in one MCP client, registry-ready listing pack. $499 founding price, you own the code.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "https://omnilert.tech/mcp-pilot" },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "https://omnilert.tech/mcp-pilot",
    siteName: "OmniLertLab",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
  },
};

const INCLUDED = [
  {
    title: "One API, up to 5 read-only tools",
    detail:
      "We wrap your existing documented API as one MCP server with up to five read-only tools, with tool descriptions written for agent selection and error handling agents can recover from.",
  },
  {
    title: "Tested in one MCP client",
    detail:
      "Schema-validated and tested end to end in one MCP client (Claude or Cursor), with a README and install config, plus an mcp-doctor report on the finished server.",
  },
  {
    title: "Registry-ready listing pack",
    detail:
      "A server.json and directory submission drafts (Glama, mcpservers and the official registry where eligible) so your server is discoverable where agent builders look. Directory acceptance is their call, not something we can promise.",
  },
  {
    title: "You own the code",
    detail:
      "The server, its tests and its docs are yours. Delivery is 5 business days from your API docs and a test key, exchanged through a secure route — never by email or form.",
  },
];

const FAQ = [
  {
    question: "What is out of scope?",
    answer:
      "Write actions, OAuth or multi-tenant auth, hosting, changes to your API, and maintenance after a 14-day defect window. If your API needs those, we say so before any payment.",
  },
  {
    question: "Why is it $499?",
    answer:
      "It is a founding price for the first three pilots, then $999. Published read-only MCP starters run $1,500–$1,999 and wrap-only offers around $750; $499 buys the tested, listing-ready outcome at a founding discount, not an hourly rate. Honestly: we have no customers for this offer yet, and the price reflects that.",
  },
  {
    question: "What if you cannot connect to my API?",
    answer:
      "Full refund if we cannot connect to your documented API within the scope above. That is stated before checkout, and we confirm scope from your docs before sending the checkout link.",
  },
] as const;

// Structured data mirrors only what is visible on this page. No ratings,
// reviews or customer claims are made.
const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Product",
      "@id": "https://omnilert.tech/mcp-pilot#product",
      name: "MCP Pilot — read-only MCP server for one documented API (founding)",
      description: DESCRIPTION,
      url: "https://omnilert.tech/mcp-pilot",
      brand: { "@type": "Brand", name: "OmniLertLab" },
      offers: {
        "@type": "Offer",
        url: "https://omnilert.tech/mcp-pilot",
        price: "499",
        priceCurrency: "USD",
        availability: "https://schema.org/InStock",
        itemCondition: "https://schema.org/NewCondition",
      },
    },
    {
      "@type": "FAQPage",
      "@id": "https://omnilert.tech/mcp-pilot#faq",
      mainEntity: FAQ.map((item) => ({
        "@type": "Question",
        name: item.question,
        acceptedAnswer: { "@type": "Answer", text: item.answer },
      })),
    },
  ],
};

function utmValue(
  searchParams: Record<string, string | string[] | undefined>,
  key: string,
  fallback: string,
): string {
  const value = searchParams[key];
  return typeof value === "string" && value.length > 0 ? value.slice(0, 80) : fallback;
}

export default async function McpPilotPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const studio = await getStudioProfile();
  if (studio.featureFlags.publicSiteEnabled === false) notFound();
  const params = await searchParams;

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
      />
      <Section className="border-b border-border pt-14 md:pt-20">
        <p className="text-sm font-medium uppercase tracking-widest text-muted-foreground">
          Founding pilot · First 3 at $499, then $999
        </p>
        <h1 className="mt-5 max-w-3xl text-balance text-display-sm font-semibold text-foreground">
          Your API, usable from Claude and ChatGPT — in 5 business days.
        </h1>
        <p className="mt-6 max-w-prose text-lg leading-8 text-muted-foreground">
          OmniLertLab builds one read-only MCP server for your existing documented API: up to 5
          tools, schema-validated, tested in one MCP client, with a registry-ready listing pack.
          Fixed price. You own the code. No customers yet — the founding price reflects that.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-4">
          <a href="#start" className={buttonStyles("primary", "md")}>
            Start the $499 MCP pilot
          </a>
          <p className="text-sm text-muted-foreground">
            $499 one-time founding price. We confirm scope from your docs before any payment.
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
              The founding pilot is{" "}
              <strong className="text-foreground">$499 one-time for the first three</strong>, then
              $999. Full refund if we cannot connect to your documented API in scope. Write
              actions, OAuth/multi-tenant, hosting and changes to your API are out of scope and
              quoted separately before any further payment.
            </p>
          </div>
          <div>
            <h2 className="text-heading-sm font-semibold tracking-tight text-foreground">
              Honest proof, no theatre
            </h2>
            <p className="mt-4 max-w-prose text-base leading-7 text-muted-foreground">
              This is a new founding offer with no customers yet, so there are no testimonials to
              show you. What exists today: our own MCP tooling is published and listed (mcp-doctor
              on Glama and npm), and every pilot ships with its mcp-doctor report so you can verify
              the server yourself before listing it.
            </p>
          </div>
        </div>
      </Section>

      <Section className="border-t border-border">
        <h2 className="text-heading-sm font-semibold tracking-tight text-foreground">
          Frequently asked questions
        </h2>
        <div className="mt-8 border-t border-border">
          {FAQ.map((item) => (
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
        <div id="start">
          <h2 className="text-heading-sm font-semibold tracking-tight text-foreground">
            Start the $499 MCP pilot
          </h2>
          <p className="mt-4 max-w-prose text-base leading-7 text-muted-foreground">
            Tell us where your API docs live and which workflows matter. We reply within 1 business
            day to confirm scope, then send the $499 checkout link — no payment is taken on this
            page, and the full-refund term above applies from checkout.
          </p>
          <McpPilotLeadForm
            utmSource={utmValue(params, "utm_source", "omnilert_tech")}
            utmMedium={utmValue(params, "utm_medium", "landing")}
            utmCampaign={utmValue(params, "utm_campaign", "mcp-pilot-499")}
          />
          <p className="mt-8 max-w-prose text-sm leading-6 text-muted-foreground">
            Made and operated by {studio.studioName} — this page and the pilot are ours; we
            disclose that affiliation wherever this offer is listed.
          </p>
        </div>
      </Section>
    </>
  );
}
