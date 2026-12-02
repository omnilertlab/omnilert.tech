/** [DSN-10] Multimodal status badges with icon + text */
import { Archive, Ban, CircleDashed, FlaskConical, Hammer, Rocket, TriangleAlert, type LucideIcon } from "lucide-react";
import { Badge, type BadgeTone } from "./badge";

const STATUS_TONES: Record<string, BadgeTone> = {
  live: "success",
  beta: "accent",
  alpha: "accent",
  in_development: "neutral",
  concept: "neutral",
  maintenance: "warning",
  deprecated: "danger",
  archived: "neutral",
};

const STATUS_LABELS: Record<string, string> = {
  live: "Live",
  beta: "Beta",
  alpha: "Alpha",
  in_development: "In development",
  concept: "Concept",
  maintenance: "Maintenance",
  deprecated: "Deprecated",
  archived: "Archived",
};

const STATUS_ICONS: Record<string, LucideIcon> = {
  live: Rocket,
  beta: FlaskConical,
  alpha: FlaskConical,
  in_development: Hammer,
  concept: CircleDashed,
  maintenance: TriangleAlert,
  deprecated: Ban,
  archived: Archive,
};

export function StatusBadge({ status }: { status: string }) {
  const Icon = STATUS_ICONS[status] ?? CircleDashed;
  return (
    <Badge tone={STATUS_TONES[status] ?? "neutral"}>
      <span className="inline-flex items-center gap-1.5">
        <Icon aria-hidden="true" className="size-3" strokeWidth={1.75} />
        {STATUS_LABELS[status] ?? status}
      </span>
    </Badge>
  );
}
