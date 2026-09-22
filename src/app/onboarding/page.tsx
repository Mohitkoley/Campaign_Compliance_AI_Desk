import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";

import { SubmitButton } from "@/components/form-controls";
import { SetupNotice } from "@/components/setup-notice";
import { signOut } from "@/actions/auth";
import { getCurrentUserContext } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * Shown to a signed-in user whose account has no workspace.
 *
 * This page deliberately uses getCurrentUserContext rather than requireUser.
 * requireUser sends profile-less users here, so calling it would send this
 * page to itself: that is exactly the redirect loop this route exists to end,
 * and it previously rendered the whole app as a blank page.
 *
 * A signup installs the workspace through the on_auth_user_created trigger, so
 * reaching this page means the account predates that trigger or the trigger
 * failed. Both need an administrator, not a retry.
 */
export default async function OnboardingPage() {
  const context = await getCurrentUserContext();

  if (!context.configured) {
    return <SetupNotice />;
  }

  if (!context.user) {
    redirect("/login");
  }

  // The workspace exists after all, so nothing is wrong: carry on.
  if (context.profile) {
    redirect("/dashboard");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6 py-12">
      <div className="w-full max-w-lg rounded-lg border border-border bg-surface p-6 md:p-8">
        <span className="flex h-10 w-10 items-center justify-center rounded-md bg-accent text-accent-foreground">
          <ShieldAlert className="h-5 w-5" aria-hidden="true" />
        </span>

        <h1 className="mt-5 text-2xl font-semibold tracking-tight">
          This account has no workspace yet
        </h1>

        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          You are signed in as{" "}
          <span className="font-medium text-foreground">{context.user.email}</span>,
          but the account is not linked to an organization, so there is nothing
          for the desk to show. Creatives, reports, and evidence all belong to an
          organization.
        </p>

        <p className="mt-4 text-sm leading-6 text-muted-foreground">
          This happens when an account was created before the workspace setup
          was in place. An administrator can link it from the Supabase dashboard
          by adding a row to <code>profiles</code> for this user.
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          <form action={signOut}>
            <SubmitButton
              pendingLabel="Signing out..."
              className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground"
            >
              Sign out
            </SubmitButton>
          </form>
        </div>
      </div>
    </main>
  );
}
