"use server";

import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth";
import { normalizePhoneNumber } from "@/lib/whatsapp/client";

function getString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export async function addWhatsAppNumber(formData: FormData) {
  const context = await requireUser();

  const phoneNumber = normalizePhoneNumber(getString(formData, "phone_number"));
  const displayName = getString(formData, "display_name") || null;

  if (phoneNumber.length < 8) {
    throw new Error("Enter the full number with country code, for example 919812345678.");
  }

  const { error } = await context.supabase.from("whatsapp_intake_links").insert({
    organization_id: context.profile.organization_id,
    created_by: context.user.id,
    phone_number: phoneNumber,
    display_name: displayName,
  });

  if (error) {
    // The number is unique across the platform so one sender maps to exactly
    // one workspace.
    throw new Error(
      error.code === "23505"
        ? "That number is already registered for intake."
        : error.message,
    );
  }

  await context.supabase.from("audit_logs").insert({
    organization_id: context.profile.organization_id,
    actor_id: context.user.id,
    actor_name: context.profile.full_name,
    actor_role: context.profile.role,
    action: "whatsapp_intake.number_added",
    entity_type: "whatsapp_intake_link",
    metadata: { phone_number: phoneNumber, display_name: displayName },
  });

  revalidatePath("/settings/intake");
}

export async function setWhatsAppNumberActive(formData: FormData) {
  const context = await requireUser();

  const id = getString(formData, "id");
  const active = getString(formData, "active") === "true";

  if (!id) {
    throw new Error("Missing intake number.");
  }

  await context.supabase
    .from("whatsapp_intake_links")
    .update({ active })
    .eq("id", id);

  await context.supabase.from("audit_logs").insert({
    organization_id: context.profile.organization_id,
    actor_id: context.user.id,
    actor_name: context.profile.full_name,
    actor_role: context.profile.role,
    action: active ? "whatsapp_intake.number_enabled" : "whatsapp_intake.number_disabled",
    entity_type: "whatsapp_intake_link",
    entity_id: id,
    metadata: { active },
  });

  revalidatePath("/settings/intake");
}

export async function removeWhatsAppNumber(formData: FormData) {
  const context = await requireUser();
  const id = getString(formData, "id");

  if (!id) {
    throw new Error("Missing intake number.");
  }

  await context.supabase.from("whatsapp_intake_links").delete().eq("id", id);

  await context.supabase.from("audit_logs").insert({
    organization_id: context.profile.organization_id,
    actor_id: context.user.id,
    actor_name: context.profile.full_name,
    actor_role: context.profile.role,
    action: "whatsapp_intake.number_removed",
    entity_type: "whatsapp_intake_link",
    entity_id: id,
    metadata: {},
  });

  revalidatePath("/settings/intake");
}
