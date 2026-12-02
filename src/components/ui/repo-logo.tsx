export interface RepoLogoProps {
  src: string;
  alt: string;
}

/** Fixed-size project mark; custom media and data-URL fallbacks share this path. */
export function RepoLogo({ src, alt }: RepoLogoProps) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- Logo sources are already sanitized same-origin media or deterministic inline SVG fallbacks.
    <img src={src} alt={alt} width={64} height={64} className="size-16 shrink-0 object-contain" />
  );
}
