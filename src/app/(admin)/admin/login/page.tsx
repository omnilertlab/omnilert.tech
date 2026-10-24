import type { Metadata } from "next";
import { getConfig } from "@/lib/config";
import { isDevAutoLoginAllowed } from "@/lib/auth/dev-login";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main id="main" className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-6 py-16">
      <p className="text-xs font-medium uppercase tracking-widest text-muted">Control center</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight text-ink">Sign in</h1>
      <p className="mt-3 text-sm text-muted">
        Operators sign in with a password, then a six-digit code from their authenticator app.
      </p>
      <LoginForm devAutoLogin={isDevAutoLoginAllowed(getConfig().raw)} />
    </main>
  );
}
