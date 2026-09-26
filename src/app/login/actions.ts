"use server";

import { redirect } from "next/navigation";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/team";

function getString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

/** Back to the login page, keeping where the person was headed. */
function loginRedirect(params: Record<string, string | null>): never {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) query.set(key, value);
  }
  redirect(`/login?${query.toString()}`);
}

export async function signIn(formData: FormData) {
  const supabase = await createSupabaseServerClient();

  if (!supabase) {
    redirect("/login?error=missing_config");
  }

  const email = getString(formData, "email");
  const password = getString(formData, "password");
  const next = safeNextPath(getString(formData, "next"));

  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    loginRedirect({ error: error.message, email, next });
  }

  // Accounts without a workspace are sent on to the welcome screen by
  // requireUser, so /dashboard is right for both kinds.
  redirect(next ?? "/dashboard");
}

export async function signUp(formData: FormData) {
  const supabase = await createSupabaseServerClient();

  if (!supabase) {
    redirect("/login?error=missing_config");
  }

  const email = getString(formData, "email");
  const password = getString(formData, "password");
  const fullName = getString(formData, "full_name");
  const next = safeNextPath(getString(formData, "next"));

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: fullName,
      },
    },
  });

  if (error) {
    loginRedirect({ error: error.message, email, next, mode: "signup" });
  }

  // With email confirmation on, there is no session until the link in the
  // confirmation email is followed.
  if (!data.session) {
    loginRedirect({ notice: "confirm_email", email, next });
  }

  redirect(next ?? "/onboarding");
}
