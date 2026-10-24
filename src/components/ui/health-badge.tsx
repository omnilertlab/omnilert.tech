import { cn } from "@/lib/utils";

export function healthGradeFor(score: number): "A" | "B" | "C" | "D" | "F" {
  if (score >= 90) return "A";
  if (score >= 80) return "B";
  if (score >= 65) return "C";
  if (score >= 50) return "D";
  return "F";
}

export function HealthBadge({ score, className }: { score: number; className?: string }) {
  const grade = healthGradeFor(score);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded border border-line px-2 py-0.5 text-xs font-semibold",
        grade === "A" ? "bg-ink text-canvas" : "bg-canvas text-ink",
        className,
      )}
      title={"Health score " + score + " / 100"}
    >
      <span aria-hidden="true">{grade}</span>
      <span className="font-normal text-current">{score}</span>
    </span>
  );
}
