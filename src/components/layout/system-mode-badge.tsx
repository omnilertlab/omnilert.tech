import { CircleCheck, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export function SystemModeBadge({
  mode,
  health,
}: {
  mode: "local" | "production";
  health: "ok" | "degraded";
}) {
  const degraded = health === "degraded";
  const Icon = degraded ? TriangleAlert : CircleCheck;
  return (
    <Badge tone={degraded ? "warning" : "success"} title={degraded ? "Configuration needs attention" : "Configuration healthy"}>
      <span className="inline-flex items-center gap-1.5">
        <Icon aria-hidden="true" className="size-3" strokeWidth={1.75} />
        {degraded ? "Configuration degraded" : mode === "production" ? "Production" : "Local workspace"}
      </span>
    </Badge>
  );
}
