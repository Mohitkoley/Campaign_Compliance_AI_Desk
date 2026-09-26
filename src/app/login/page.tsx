import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";

import { SubmitButton } from "@/components/form-controls";
import { SetupNotice } from "@/components/setup-notice";
import { getCurrentUserContext } from "@/lib/auth";
import { safeNextPath } from "@/lib/team";
import { signIn, signUp } from "./actions";
import { PasswordField } from "./password-field";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string;
    next?: string;
    email?: string;
    mode?: string;
    notice?: string;
  }>;
}) {
  const context = await getCurrentUserContext();
  const params = await searchParams;

  if (!context.configured) {
    return <SetupNotice />;
  }

  const next = safeNextPath(params.next);
  const email = params.email ?? "";
  const fromInvite = next?.startsWith("/invite/") ?? false;

  if (context.user) {
    redirect(next ?? "/dashboard");
  }

  const signInForm = (
    <div key="signin">
      <h2 className="text-2xl font-semibold">Sign in</h2>
      <form action={signIn} className="mt-4 space-y-4">
        {next ? <input type="hidden" name="next" value={next} /> : null}
        <input
          required
          type="email"
          name="email"
          defaultValue={email}
          placeholder="Email"
          className="w-full rounded-md border border-border bg-background px-3 py-2"
        />
        <PasswordField name="password" placeholder="Password" />
        <SubmitButton
          pendingLabel="Signing in..."
          className="w-full rounded-md bg-accent px-4 py-2 font-semibold text-accent-foreground"
        >
          Sign in
        </SubmitButton>
      </form>
    </div>
  );

  const signUpForm = (
    <div key="signup">
      <h2 className="text-2xl font-semibold">Create account</h2>
      <form action={signUp} className="mt-4 space-y-4">
        {next ? <input type="hidden" name="next" value={next} /> : null}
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
          defaultValue={email}
          placeholder="Email"
          className="w-full rounded-md border border-border bg-background px-3 py-2"
        />
        <PasswordField name="password" minLength={8} placeholder="Password" />
        <SubmitButton
          pendingLabel="Creating account..."
          className="w-full rounded-md border border-border px-4 py-2 font-semibold"
        >
          Create account
        </SubmitButton>
      </form>
      {!fromInvite ? (
        <p className="mt-3 text-xs leading-5 text-muted-foreground">
          Joining an existing team? Use the email address your invitation was
          sent to, and you will be able to join it right after.
        </p>
      ) : null}
    </div>
  );

  const forms = params.mode === "signup" ? [signUpForm, signInForm] : [signInForm, signUpForm];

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

          {params.notice === "confirm_email" ? (
            <div className="rounded-md border border-border bg-surface-strong p-3 text-sm leading-6">
              Account created. Check {email ? <strong>{email}</strong> : "your inbox"} for a
              confirmation link, follow it, then sign in below
              {fromInvite ? " to accept your invitation" : ""}.
            </div>
          ) : fromInvite ? (
            <div className="rounded-md border border-border bg-surface-strong p-3 text-sm leading-6">
              Sign in or create an account{email ? <> with <strong>{email}</strong></> : null} to
              accept your invitation.
            </div>
          ) : null}

          {forms[0]}
          <div className="border-t border-border pt-8">{forms[1]}</div>
        </div>
      </section>
    </main>
  );
}
