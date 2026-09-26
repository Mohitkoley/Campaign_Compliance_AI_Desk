import Link from "next/link";
import { MailCheck, ShieldCheck } from "lucide-react";

import { SubmitButton } from "@/components/form-controls";
import { SetupNotice } from "@/components/setup-notice";
import { signOut } from "@/actions/auth";
import { getCurrentUserContext } from "@/lib/auth";
import { roleLabel } from "@/lib/team";
import { formatDate } from "@/lib/utils";
import { acceptInvitation } from "../../onboarding/actions";

export const dynamic = "force-dynamic";

type Preview = {
  organization_name: string;
  role: string;
  email: string;
  invited_by_name: string | null;
  status: "pending" | "accepted" | "declined" | "revoked" | "expired";
  expires_at: string;
};

const closedMessages: Record<Exclude<Preview["status"], "pending">, string> = {
  accepted: "This invitation has already been accepted.",
  declined: "This invitation was declined.",
  revoked: "This invitation was withdrawn by the workspace admin.",
  expired: "This invitation has expired.",
};

/**
 * Where an invite link lands. Works signed out: it says who invited whom to
 * what, then routes the person through sign-in or sign-up with the invited
 * email, and back here to accept.
 */
export default async function InvitePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const context = await getCurrentUserContext();

  if (!context.configured || !context.supabase) {
    return <SetupNotice />;
  }

  const { token } = await params;
  const { error } = await searchParams;

  const { data } = await context.supabase.rpc("invitation_preview", { p_token: token });
  const preview = ((data ?? []) as Preview[])[0] ?? null;

  const here = `/invite/${encodeURIComponent(token)}`;
  const signedInEmail = context.user?.email?.toLowerCase() ?? null;

  let body: React.ReactNode;

  if (!preview) {
    body = (
      <Notice title="This invite link is not valid">
        Check that the whole link was copied, or ask the workspace admin to send
        a new invitation.
      </Notice>
    );
  } else if (preview.status !== "pending") {
    body = (
      <Notice title={closedMessages[preview.status]}>
        {preview.status === "accepted" && context.user ? (
          <Link href="/dashboard" className="font-medium underline">
            Go to your dashboard
          </Link>
        ) : (
          "Ask the workspace admin to send a new invitation if you still need access."
        )}
      </Notice>
    );
  } else if (!context.user) {
    const query = `next=${encodeURIComponent(here)}&email=${encodeURIComponent(preview.email)}`;
    body = (
      <div className="mt-6 space-y-3">
        <p className="text-sm text-muted-foreground">
          Sign in, or create an account, with{" "}
          <span className="font-medium text-foreground">{preview.email}</span> to accept.
        </p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Link
            href={`/login?${query}&mode=signup`}
            className="inline-flex justify-center rounded-md bg-accent px-4 py-2 font-semibold text-accent-foreground"
          >
            Create account
          </Link>
          <Link
            href={`/login?${query}`}
            className="inline-flex justify-center rounded-md border border-border px-4 py-2 font-semibold"
          >
            I already have an account
          </Link>
        </div>
      </div>
    );
  } else if (signedInEmail !== preview.email) {
    body = (
      <Notice title="This invitation is for a different email">
        It was sent to <span className="font-medium text-foreground">{preview.email}</span>, but
        you are signed in as{" "}
        <span className="font-medium text-foreground">{context.user.email}</span>. Sign out and
        sign in with the invited address, or ask the admin to invite this one.
        <form action={signOut} className="mt-4">
          <SubmitButton
            pendingLabel="Signing out..."
            className="rounded-md border border-border px-4 py-2 text-sm font-semibold"
          >
            Sign out
          </SubmitButton>
        </form>
      </Notice>
    );
  } else if (context.profile) {
    body = (
      <Notice title="You already belong to a workspace">
        An account can be in one workspace at a time. To move to{" "}
        {preview.organization_name}, ask an admin of your current workspace to
        remove you, then open this link again.{" "}
        <Link href="/dashboard" className="font-medium underline">
          Back to your dashboard
        </Link>
      </Notice>
    );
  } else {
    body = (
      <form action={acceptInvitation} className="mt-6">
        <input type="hidden" name="token" value={token} />
        <SubmitButton
          pendingLabel="Joining..."
          className="w-full rounded-md bg-accent px-4 py-2 font-semibold text-accent-foreground sm:w-auto"
        >
          Join {preview.organization_name}
        </SubmitButton>
      </form>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-lg rounded-lg border border-border bg-surface p-6 md:p-8">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-md bg-accent text-accent-foreground">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="font-semibold">Campaign Compliance AI Desk</span>
        </div>

        {preview ? (
          <>
            <MailCheck className="mt-8 h-8 w-8 text-accent" aria-hidden="true" />
            <h1 className="mt-3 text-2xl font-semibold tracking-tight">
              Join {preview.organization_name}
            </h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {preview.invited_by_name ?? "A workspace admin"} invited{" "}
              <span className="font-medium text-foreground">{preview.email}</span> to join as{" "}
              {roleLabel(preview.role).toLowerCase()}.
              {preview.status === "pending"
                ? ` The invitation expires ${formatDate(preview.expires_at)}.`
                : ""}
            </p>
          </>
        ) : null}

        {error ? (
          <div className="mt-6 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            {error}
          </div>
        ) : null}

        {body}
      </div>
    </main>
  );
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-6 rounded-md border border-border bg-background p-4">
      <h2 className="font-semibold">{title}</h2>
      <div className="mt-2 text-sm leading-6 text-muted-foreground">{children}</div>
    </div>
  );
}
