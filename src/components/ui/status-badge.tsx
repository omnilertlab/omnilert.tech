/** [DSN-10] Multimodal status badges with icon + text */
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

export function StatusBadge({ status }: { status: string }) {
  return (
    <Badge tone={STATUS_TONES[status] ?? "neutral"} dot>
      {STATUS_LABELS[status] ?? status}
    </Badge>
  );
}
