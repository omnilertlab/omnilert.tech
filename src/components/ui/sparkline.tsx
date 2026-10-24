import { cn } from "@/lib/utils";

export interface SparklineProps {
  values: number[];
  label: string;
  width?: number;
  height?: number;
  className?: string;
}

export function Sparkline({ values, label, width = 120, height = 32, className }: SparklineProps) {
  if (values.length < 2) return null;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const stepX = width / (values.length - 1);
  const points = values
    .map((value, index) => {
      const x = index * stepX;
      const y = height - ((value - min) / span) * height;
      return x.toFixed(2) + "," + y.toFixed(2);
    })
    .join(" ");
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={"0 0 " + width + " " + height}
      className={cn("h-8 w-32 overflow-visible", className)}
      preserveAspectRatio="none"
    >
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}
