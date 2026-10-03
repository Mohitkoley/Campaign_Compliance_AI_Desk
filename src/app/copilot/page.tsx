import { Suspense } from "react";

import { AiWorkspace } from "@/components/ai-workspace";
import { AppShell } from "@/components/app-shell";
import { SetupNotice } from "@/components/setup-notice";
import { requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function CopilotPage() {
  const context = await requireUser();
  if (!context.configured) return <SetupNotice />;

  return <AppShell profile={context.profile} isPlatformAdmin={context.isPlatformAdmin} active="/copilot"><Suspense fallback={<div className="min-h-[70vh] rounded-2xl border border-border bg-surface" />}><AiWorkspace organizationId={context.profile.organization_id} userId={context.user.id} /></Suspense></AppShell>;
}
