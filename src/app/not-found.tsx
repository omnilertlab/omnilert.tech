import Link from "next/link";
import { buttonStyles } from "@/components/ui";

export default function NotFound() {
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-3xl flex-col justify-center px-6">
      <p className="text-xs font-medium uppercase tracking-widest text-muted">404</p>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight text-ink">This page does not exist.</h1>
      <p className="mt-4 text-muted">The link may be outdated, or the project may have been unpublished.</p>
      <div className="mt-8 flex gap-3">
        <Link href="/" className={buttonStyles("primary", "sm")}>Back to the studio</Link>
        <Link href="/projects" className={buttonStyles("secondary", "sm")}>Browse projects</Link>
      </div>
    </main>
  );
}
