import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";

import { SetupNotice } from "@/components/setup-notice";
import { getCurrentUserContext } from "@/lib/auth";
import { signIn, signUp } from "./actions";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const context = await getCurrentUserContext();
  const params = await searchParams;

  if (!context.configured) {
    return <SetupNotice />;
  }

  if (context.user) {
    redirect("/dashboard");
  }

  return (
    <main className="grid min-h-screen bg-background lg:grid-cols-[1fr_520px]">
      <section className="flex flex-col justify-between px-6 py-8 sm:px-10">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-md bg-accent text-accent-foreground">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="font-semibold">Campaign Compliance AI Desk</span>
        </div>

        <div className="max-w-2xl py-16">
          <p className="text-sm font-semibold uppercase tracking-wide text-accent">
            AI-assisted risk detection
          </p>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">
            Review campaign creatives before publishing.
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-8 text-muted-foreground">
            Upload posters, PDFs, scripts, and captions, then keep structured
            risk reports, MCMC workflow history, evidence records, and human
            reviewer decisions in one audit-ready desk.
          </p>
          <p className="mt-8 rounded-md border border-border bg-surface p-4 text-sm text-muted-foreground">
            AI output is risk detection only. Human legal/compliance review is
            required before publishing or taking action.
          </p>
        </div>

        <p className="text-xs text-muted-foreground">
          Built for safe compliance workflows, not voter manipulation or
          targeting.
        </p>
      </section>

      <section className="flex items-center border-l border-border bg-surface px-6 py-10 sm:px-10">
        <div className="w-full space-y-8">
          {params.error ? (
            <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              {params.error === "missing_config"
                ? "Supabase environment variables are missing."
                : decodeURIComponent(params.error)}
            </div>
          ) : null}

          <div>
            <h2 className="text-2xl font-semibold">Sign in</h2>
            <form action={signIn} className="mt-4 space-y-4">
              <input
                required
                type="email"
                name="email"
                placeholder="Email"
                className="w-full rounded-md border border-border bg-background px-3 py-2"
              />
              <input
                required
                type="password"
                name="password"
                placeholder="Password"
                className="w-full rounded-md border border-border bg-background px-3 py-2"
              />
              <button className="w-full rounded-md bg-accent px-4 py-2 font-semibold text-accent-foreground">
                Sign in
              </button>
            </form>
          </div>

          <div className="border-t border-border pt-8">
            <h2 className="text-2xl font-semibold">Create account</h2>
            <form action={signUp} className="mt-4 space-y-4">
              <input
                required
                name="full_name"
                placeholder="Full name"
                className="w-full rounded-md border border-border bg-background px-3 py-2"
              />
              <input
                required
                type="email"
                name="email"
                placeholder="Email"
                className="w-full rounded-md border border-border bg-background px-3 py-2"
              />
              <input
                required
                type="password"
                name="password"
                minLength={8}
                placeholder="Password"
                className="w-full rounded-md border border-border bg-background px-3 py-2"
              />
              <button className="w-full rounded-md border border-border px-4 py-2 font-semibold">
                Create account
              </button>
            </form>
          </div>
        </div>
      </section>
    </main>
  );
}
