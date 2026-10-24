import { cn } from "@/lib/utils";

export interface TagListProps {
  tags: string[];
  max?: number;
  className?: string;
}

export function TagList({ tags, max = 3, className }: TagListProps) {
  const visible = tags.slice(0, max);
  const hidden = tags.length - visible.length;
  return (
    <ul className={cn("flex flex-wrap gap-1.5", className)}>
      {visible.map((tag) => (
        <li key={tag} className="rounded border border-line px-2 py-0.5 text-xs text-muted">
          {tag}
        </li>
      ))}
      {hidden > 0 ? (
        <li className="rounded border border-dashed border-line px-2 py-0.5 text-xs text-muted">
          +{hidden}
        </li>
      ) : null}
    </ul>
  );
}
