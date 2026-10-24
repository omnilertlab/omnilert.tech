import type { Metadata } from "next";
import { Badge, Section, SectionHeading } from "@/components/ui";
import { getConfig } from "@/lib/config";
import { getStudioProfile } from "@/lib/content/studio";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Status", description: "Live subsystem modes and platform health." };

const LABELS: Record<string, string> = {
  db: "Database",
  kv: "Key-value store",
  blob: "Blob storage",
  ai: "AI provider",
  github: "GitHub sync",
  email: "Transactional email",
};

export default async function StatusPage() {
  const config = getConfig();
  const studio = await getStudioProfile();
  const modes = Object.entries(config.modes) as Array<[string, string]>;
  return (
    <Section className="pt-16">
      <SectionHeading
        level={1}
        eyebrow="Status"
        title="System health."
        description="Subsystem modes are resolved at startup from configuration. Zero-env deployments run local drivers."
      />
      <ul className="mt-10 divide-y divide-line border-y border-line">
        {modes.map(([key, mode]) => (
          <li key={key} className="flex items-center justify-between gap-4 py-4">
            <span className="text-sm text-ink">{LABELS[key] ?? key}</span>
            <Badge tone={mode === "mock" || mode === "local-mailbox" || mode === "memory" || mode === "local" || mode === "local-sqlite" ? "neutral" : "success"}>
              {mode}
            </Badge>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-sm text-muted">Platform health: {config.health} · Studio: {studio.studioName}</p>
    </Section>
  );
}
