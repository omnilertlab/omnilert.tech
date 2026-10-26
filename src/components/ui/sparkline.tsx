import { cn } from "@/lib/utils";

export interface SparklineProps {
  values: number[];
  label: string;
  width?: number;
  height?: number;
  className?: string;
}

/**
 * `overflow-visible` used to let the stroke escape the SVG box: a trailing point at
 * y=0 painted its half-stroke past the right edge, which widened the document and
 * gave the home page 67px of horizontal scroll at 768px ([DSN-1], [PUB-1]). The
 * points are now inset by half the stroke width, so the line stays inside the viewBox
 * with no clipping and no overflow.
 */
export function Sparkline({ values, label, width = 120, height = 32, className }: SparklineProps) {
  if (values.length < 2) return null;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  // Inset by half the stroke width so neither end of the polyline is clipped and
  // neither end paints outside the box.
  const pad = 1.5;
  const points = values
    .map((value, index) => {
      const x = pad + index * ((width - pad * 2) / (values.length - 1));
      const raw = height - ((value - min) / span) * height;
      const y = Math.min(height - pad, Math.max(pad, raw));
      return x.toFixed(2) + "," + y.toFixed(2);
    })
    .join(" ");
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={"0 0 " + width + " " + height}
      className={cn("h-8 w-32", className)}
      preserveAspectRatio="none"
    >
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}
