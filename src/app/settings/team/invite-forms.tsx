"use client";

import { useActionState, useState } from "react";
import { Check, Copy } from "lucide-react";

import { SubmitButton } from "@/components/form-controls";
import type { UserRole } from "@/lib/types";
import { createInvitation, resendInvitation, type InviteState } from "./actions";

type RoleOption = { value: UserRole; label: string; description: string };

export function InviteForm({ roles }: { roles: RoleOption[] }) {
  const [state, action] = useActionState(createInvitation, null);
  const [role, setRole] = useState<UserRole>("reviewer");

  return (
    <div>
      <form action={action} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_180px]">
          <label className="block">
            <span className="text-sm font-medium">Email address</span>
            <input
              required
              type="email"
              name="email"
              placeholder="colleague@example.com"
              className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium">Role</span>
            <select
              name="role"
              value={role}
              onChange={(event) => setRole(event.target.value as UserRole)}
              className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
            >
              {roles.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="text-xs text-muted-foreground">
          {roles.find((option) => option.value === role)?.description}
        </p>
        <SubmitButton
          pendingLabel="Inviting..."
          className="rounded-md bg-accent px-4 py-2 font-semibold text-accent-foreground"
        >
          Send invitation
        </SubmitButton>
      </form>
      <InviteResult state={state} />
    </div>
  );
}

export function ResendButton({ invitationId }: { invitationId: string }) {
  const [state, action] = useActionState(resendInvitation, null);

  return (
    <div className="min-w-0">
      <form action={action}>
        <input type="hidden" name="invitation_id" value={invitationId} />
        <SubmitButton
          pendingLabel="..."
          className="rounded-md border border-border px-3 py-1.5 text-xs font-medium"
        >
          New link
        </SubmitButton>
      </form>
      <InviteResult state={state} />
    </div>
  );
}

function InviteResult({ state }: { state: InviteState }) {
  if (!state) return null;

  return (
    <div
      role="status"
      className={`mt-4 rounded-md border p-3 text-sm ${
        state.ok
          ? "border-border bg-surface-strong"
          : "border-red-200 bg-red-50 text-red-800"
      }`}
    >
      <p>{state.message}</p>
      {state.link ? <CopyLink link={state.link} /> : null}
    </div>
  );
}

function CopyLink({ link }: { link: string }) {
  const [copied, setCopied] = useState(false);

  return (
    <div className="mt-3 flex items-center gap-2">
      <input
        readOnly
        value={link}
        onFocus={(event) => event.currentTarget.select()}
        className="min-w-0 flex-1 rounded-md border border-border bg-background px-3 py-1.5 font-mono text-xs"
        aria-label="Invitation link"
      />
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(link);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {
            // Clipboard can be blocked; the field is selectable instead.
          }
        }}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs font-medium"
      >
        {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

/** A submit button that asks first, for actions that are awkward to undo. */
export function ConfirmSubmit({
  label,
  question,
  className,
}: {
  label: string;
  question: string;
  className?: string;
}) {
  return (
    <SubmitButton
      pendingLabel="..."
      className={className}
      onClick={(event) => {
        if (!window.confirm(question)) event.preventDefault();
      }}
    >
      {label}
    </SubmitButton>
  );
}
