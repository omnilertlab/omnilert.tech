"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, buttonStyles } from "@/components/ui/button";

type Stage = "credentials" | "totp" | "magic";

const FIELD =
  "mt-1 h-10 w-full rounded border border-line bg-surface px-3 text-sm text-ink placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

export function LoginForm({ devAutoLogin }: { devAutoLogin: boolean }) {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function post(url: string, body: Record<string, unknown>) {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" },
      body: JSON.stringify(body),
    });
    const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: response.ok, payload };
  }

  async function submitCredentials(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const { ok, payload } = await post("/api/auth/login", { email, password });
    setBusy(false);
    if (!ok) {
      setError(typeof payload.error === "string" ? payload.error : "Sign in failed");
      return;
    }
    if (payload.requiresTotp) {
      setStage("totp");
      return;
    }
    router.push("/admin");
    router.refresh();
  }

  async function submitTotp(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const digits = code.replace(/\s+/g, "");
    const body = /^[0-9]{6}$/.test(digits) ? { code: digits } : { recoveryCode: digits };
    const { ok, payload } = await post("/api/auth/totp", body);
    setBusy(false);
    if (!ok) {
      setError(typeof payload.error === "string" ? payload.error : "Code rejected");
      return;
    }
    router.push("/admin");
    router.refresh();
  }

  async function requestMagicLink(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const { ok } = await post("/api/auth/magic-link", { email });
    setBusy(false);
    setNotice(ok ? "If that address has an account, a sign-in link is on its way." : "Request failed. Try again.");
  }

  async function devLogin() {
    setBusy(true);
    setError(null);
    const { ok, payload } = await post("/api/auth/dev-login", {});
    setBusy(false);
    if (!ok) {
      setError(typeof payload.error === "string" ? payload.error : "Dev sign-in unavailable");
      return;
    }
    router.push("/admin");
    router.refresh();
  }

  return (
    <div className="mt-8">
      {error ? (
        <p role="alert" className="mb-4 rounded border border-line bg-surface px-3 py-2 text-sm text-ink">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="mb-4 rounded border border-line bg-surface px-3 py-2 text-sm text-muted">
          {notice}
        </p>
      ) : null}

      {stage === "credentials" ? (
        <form onSubmit={submitCredentials} className="space-y-4">
          <div>
            <label htmlFor="email" className="text-xs font-medium uppercase tracking-widest text-muted">Email</label>
            <input id="email" type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className={FIELD} />
          </div>
          <div>
            <label htmlFor="password" className="text-xs font-medium uppercase tracking-widest text-muted">Password</label>
            <input id="password" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={FIELD} />
          </div>
          <Button type="submit" disabled={busy} className="w-full">{busy ? "Signing in…" : "Continue"}</Button>
        </form>
      ) : null}

      {stage === "totp" ? (
        <form onSubmit={submitTotp} className="space-y-4">
          <div>
            <label htmlFor="code" className="text-xs font-medium uppercase tracking-widest text-muted">Authenticator code or recovery code</label>
            <input
              id="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className={FIELD}
              placeholder="123 456"
            />
          </div>
          <Button type="submit" disabled={busy} className="w-full">{busy ? "Verifying…" : "Verify"}</Button>
        </form>
      ) : null}

      <div className="mt-6 flex flex-col gap-3 border-t border-line pt-6">
        {stage !== "magic" ? (
          <button type="button" onClick={() => { setStage("magic"); setError(null); }} className={buttonStyles("ghost", "sm", "justify-start")}>
            Email me a sign-in link instead
          </button>
        ) : (
          <form onSubmit={requestMagicLink} className="space-y-3">
            <label htmlFor="magic-email" className="text-xs font-medium uppercase tracking-widest text-muted">Email</label>
            <input id="magic-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={FIELD} />
            <Button type="submit" variant="secondary" disabled={busy} className="w-full">Send link</Button>
          </form>
        )}
        {devAutoLogin ? (
          <button type="button" onClick={devLogin} disabled={busy} className={buttonStyles("secondary", "sm", "justify-center")}>
            Instant dev owner sign-in
          </button>
        ) : null}
      </div>
    </div>
  );
}
