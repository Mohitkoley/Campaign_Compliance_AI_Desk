"use server";

import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth";

function getString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export async function updateProfile(formData: FormData) {
  const context = await requireUser();
  const fullName = getString(formData, "full_name") || null;

  await context.supabase
    .from("profiles")
    .update({ full_name: fullName })
    .eq("id", context.user.id);

  await context.supabase.from("audit_logs").insert({
    organization_id: context.profile.organization_id,
    actor_id: context.user.id,
    actor_name: fullName,
    actor_role: context.profile.role,
    action: "profile.updated",
    entity_type: "profile",
    entity_id: context.user.id,
    metadata: { full_name: fullName },
  });

  revalidatePath("/settings");
}
