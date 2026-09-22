import { redirect } from "next/navigation";

import { getCurrentUserContext } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export function getSuperAdminEmails() {
  return (process.env.SUPER_ADMIN_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

export function isPlatformAdminEmail(email?: string | null) {
  if (!email) return false;
  return getSuperAdminEmails().includes(email.toLowerCase());
}

export async function getPlatformAdminState() {
  const context = await getCurrentUserContext();

  if (!context.configured) {
    redirect("/login?error=missing_config");
  }

  if (!context.user) {
    redirect("/login");
  }

  if (!isPlatformAdminEmail(context.user.email)) {
    redirect("/dashboard");
  }

  if (!context.profile) {
    redirect("/onboarding");
  }

  const admin = createSupabaseAdminClient();

  if (!admin) {
    return {
      configured: false as const,
      reason: "missing_service_role",
      user: context.user,
      profile: context.profile,
      email: context.user.email ?? "",
    };
  }

  return {
    configured: true as const,
    admin,
    user: context.user,
    profile: context.profile,
    email: context.user.email ?? "",
  };
}

export async function requirePlatformAdmin() {
  const state = await getPlatformAdminState();

  if (!state.configured) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY is required for platform admin workflows.",
    );
  }

  return state;
}
