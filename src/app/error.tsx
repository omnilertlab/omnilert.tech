"use client";

import { Button } from "@/components/ui/button";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-3xl flex-col justify-center px-6">
      <p className="text-xs font-medium uppercase tracking-widest text-muted">Error</p>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight text-ink">Something went wrong.</h1>
      <p className="mt-4 text-muted">
        The page failed to render. The failure has been logged with reference {error.digest ?? "unknown"}.
      </p>
      <div className="mt-8">
        <Button onClick={reset}>Try again</Button>
      </div>
    </main>
  );
}
