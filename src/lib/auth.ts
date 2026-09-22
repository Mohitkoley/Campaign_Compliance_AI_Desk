import { redirect } from "next/navigation";
import type { SupabaseClient, User } from "@supabase/supabase-js";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

type AuthenticatedContext = {
  configured: true;
  supabase: SupabaseClient;
  user: User;
  profile: Profile;
  isPlatformAdmin: boolean;
};

function isAllowlistedPlatformAdmin(email?: string | null) {
  if (!email) return false;

  return (process.env.SUPER_ADMIN_EMAILS ?? "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean)
    .includes(email.toLowerCase());
}

export async function getCurrentUserContext() {
  const supabase = await createSupabaseServerClient();

  if (!supabase) {
    return {
      configured: false,
      supabase,
      user: null,
      profile: null,
    };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      configured: true,
      supabase,
      user: null,
      profile: null,
    };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, organization_id, full_name, role")
    .eq("id", user.id)
    .maybeSingle<Profile>();

  return {
    configured: true,
    supabase,
    user,
    profile,
    isPlatformAdmin: isAllowlistedPlatformAdmin(user.email),
  };
}

export async function requireUser(): Promise<AuthenticatedContext> {
  const context = await getCurrentUserContext();

  if (!context.configured) {
    redirect("/login?error=missing_config");
  }

  if (!context.user) {
    redirect("/login");
  }

  // Never send a profile-less user to a page that itself calls requireUser:
  // /settings did exactly that, so the redirect bounced forever and every
  // page in the app rendered blank. /onboarding requires no profile.
  if (!context.profile) {
    redirect("/onboarding");
  }

  return context as AuthenticatedContext;
}
