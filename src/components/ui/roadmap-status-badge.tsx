import { CircleCheck, CircleDashed, CirclePause, CircleX, LoaderCircle, type LucideIcon } from "lucide-react";
import { Badge, type BadgeTone } from "./badge";

const STATUS: Record<string, { icon: LucideIcon; tone: BadgeTone }> = {
  in_progress: { icon: LoaderCircle, tone: "accent" },
  shipped: { icon: CircleCheck, tone: "success" },
  paused: { icon: CirclePause, tone: "warning" },
  cancelled: { icon: CircleX, tone: "danger" },
  planned: { icon: CircleDashed, tone: "neutral" },
};

export function RoadmapStatusBadge({ status }: { status: string }) {
  const { icon: Icon, tone } = STATUS[status] ?? STATUS.planned!;
  return (
    <Badge tone={tone}>
      <span className="inline-flex items-center gap-1.5">
        <Icon aria-hidden="true" className="size-3" strokeWidth={1.75} />
        {status.replaceAll("_", " ")}
      </span>
    </Badge>
  );
}
