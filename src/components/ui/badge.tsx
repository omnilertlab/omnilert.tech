import { cn } from "@/lib/utils";

export type BadgeTone = "neutral" | "accent" | "success" | "warning" | "danger" | "info";

const TONES: Record<BadgeTone, string> = {
  neutral: "border-border text-muted-foreground",
  accent: "border-frost text-frost",
  success: "border-border text-muted-foreground",
  warning: "border-border text-muted-foreground",
  danger: "border-border text-muted-foreground",
  info: "border-border text-muted-foreground",
};

export interface BadgeProps {
  tone?: BadgeTone;
  dot?: boolean;
  className?: string;
  title?: string;
  children: React.ReactNode;
}

export function Badge({ tone = "neutral", dot = false, className, title, children }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex min-h-6 items-center gap-1.5 rounded-full border px-2 py-1 font-mono text-2xs font-medium leading-none",
        TONES[tone],
        className,
      )}
      title={title}
    >
      {dot ? <span aria-hidden="true" className="size-1.5 rounded-full bg-current" /> : null}
      {children}
    </span>
  );
}
