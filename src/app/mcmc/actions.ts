"use server";

import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth";
import type { McmcStatus } from "@/lib/types";

function getString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export async function createMcmcItem(formData: FormData) {
  const context = await requireUser();

  const title = getString(formData, "title");
  const platform = getString(formData, "platform") || null;
  const publishDate = getString(formData, "publish_date") || null;
  const candidateParty = getString(formData, "candidate_party") || null;
  const language = getString(formData, "language") || null;
  const targetGeography = getString(formData, "target_geography") || null;
  const expenditureNotes = getString(formData, "expenditure_notes") || null;

  if (!title) {
    throw new Error("Title is required.");
  }

  const { data, error } = await context.supabase
    .from("mcmc_items")
    .insert({
      organization_id: context.profile.organization_id,
      created_by: context.user.id,
      title,
      platform,
      publish_date: publishDate || null,
      candidate_party: candidateParty,
      language,
      target_geography: targetGeography,
      expenditure_notes: expenditureNotes,
      status: "needs_review",
    })
    .select("id")
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? "Unable to create MCMC item.");
  }

  await context.supabase.from("audit_logs").insert({
    organization_id: context.profile.organization_id,
    actor_id: context.user.id,
    actor_name: context.profile.full_name,
    actor_role: context.profile.role,
    action: "mcmc.created",
    entity_type: "mcmc_item",
    entity_id: data.id,
    metadata: { status: "needs_review" },
  });

  await context.supabase.from("vault_items").insert({
    organization_id: context.profile.organization_id,
    created_by: context.user.id,
    title: `MCMC checklist: ${title}`,
    record_type: "mcmc_checklist",
    entity_type: "mcmc_item",
    entity_id: data.id,
    summary: "MCMC checklist item created.",
  });

  revalidatePath("/mcmc");
}

export async function updateMcmcStatus(formData: FormData) {
  const context = await requireUser();
  const id = getString(formData, "id");
  const status = getString(formData, "status") as McmcStatus;

  if (!id || !status) {
    throw new Error("Invalid MCMC status update.");
  }

  await context.supabase.from("mcmc_items").update({ status }).eq("id", id);
  await context.supabase.from("audit_logs").insert({
    organization_id: context.profile.organization_id,
    actor_id: context.user.id,
    actor_name: context.profile.full_name,
    actor_role: context.profile.role,
    action: "mcmc.status_updated",
    entity_type: "mcmc_item",
    entity_id: id,
    metadata: { status },
  });

  revalidatePath("/mcmc");
}
