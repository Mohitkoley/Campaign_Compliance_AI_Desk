import { AppShell } from "@/components/app-shell";
import type { Profile } from "@/lib/types";

export function PlatformAdminSetupNotice({ profile }: { profile: Profile }) {
  return (
    <AppShell profile={profile} isPlatformAdmin={true} active="/super-admin">
      <div className="max-w-3xl rounded-lg border border-border bg-surface p-8">
        <p className="text-sm font-semibold uppercase tracking-wide text-accent">
          Super admin setup required
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">
          Add the Supabase service-role key
        </h1>
        <p className="mt-4 text-muted-foreground">
          The platform admin area needs `SUPABASE_SERVICE_ROLE_KEY` because it
          reads and manages client organizations across tenant RLS boundaries.
          Keep this value server-only and never expose it with `NEXT_PUBLIC_`.
        </p>
      </div>
    </AppShell>
  );
}
