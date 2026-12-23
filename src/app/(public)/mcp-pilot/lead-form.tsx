"use client";

import { useState } from "react";
import { buttonStyles } from "@/components/ui/button";

const INPUT_CLASS =
  "mt-2 w-full rounded-lg border border-border bg-background px-4 py-3 text-base text-foreground";
const LABEL_CLASS = "block text-sm font-semibold text-foreground";

export function McpPilotLeadForm({
  utmSource,
  utmMedium,
  utmCampaign,
}: {
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
}) {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [message, setMessage] = useState("");

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());
    setState("sending");
    setMessage("Sending…");
    try {
      const res = await fetch("/api/mcp-pilot-lead", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...data,
          utm_source: utmSource,
          utm_medium: utmMedium,
          utm_campaign: utmCampaign,
        }),
      });
      const out = (await res.json().catch(() => ({}))) as { error?: string };
      if (res.ok) {
        setState("sent");
        setMessage(
          "Thanks — your pilot request is in. We reply within 1 business day to confirm scope, then send the $499 checkout link. No payment has been taken.",
        );
        form.reset();
      } else {
        setState("error");
        setMessage("Could not send: " + (out.error || res.status) + ". Please email hi@omnilert.tech instead.");
      }
    } catch {
      setState("error");
      setMessage("Network error — please email hi@omnilert.tech instead.");
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-8 max-w-xl space-y-5">
      <div>
        <label htmlFor="mcp-pilot-name" className={LABEL_CLASS}>
          Name *
        </label>
        <input id="mcp-pilot-name" name="name" required maxLength={160} className={INPUT_CLASS} />
      </div>
      <div>
        <label htmlFor="mcp-pilot-email" className={LABEL_CLASS}>
          Work email *
        </label>
        <input
          id="mcp-pilot-email"
          name="email"
          type="email"
          required
          maxLength={254}
          className={INPUT_CLASS}
        />
      </div>
      <div>
        <label htmlFor="mcp-pilot-company" className={LABEL_CLASS}>
          Company / product
        </label>
        <input id="mcp-pilot-company" name="company" maxLength={200} className={INPUT_CLASS} />
      </div>
      <div>
        <label htmlFor="mcp-pilot-need" className={LABEL_CLASS}>
          Your API docs URL and the workflows you want as tools *
        </label>
        <textarea
          id="mcp-pilot-need"
          name="need"
          required
          rows={5}
          maxLength={4000}
          placeholder="e.g. https://docs.example.com/api — list projects, search tickets, get invoice status. Target client: Claude."
          className={INPUT_CLASS}
        />
        <p className="mt-2 text-sm text-muted-foreground">
          Public docs URL only — never paste an API key or password into this form. Test keys are
          exchanged later through a secure route.
        </p>
      </div>
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 overflow-hidden opacity-0">
        <label>
          Website <input name="website_url" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <button type="submit" disabled={state === "sending"} className={buttonStyles("primary", "md")}>
        Start the $499 MCP pilot
      </button>
      <p role="status" className="text-sm leading-6 text-muted-foreground">
        {message ||
          "Submitting sends a pilot request, not a payment: we confirm your API is in scope first, then send the $499 checkout link. Full refund if we cannot connect to your documented API in scope."}
      </p>
    </form>
  );
}
