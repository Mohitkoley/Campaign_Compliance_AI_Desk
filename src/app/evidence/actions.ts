"use server";

import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth";
import { storageBucket } from "@/lib/env";
import { safeFileName } from "@/lib/utils";

function getString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export async function createEvidenceItem(formData: FormData) {
  const context = await requireUser();
  const title = getString(formData, "title");
  const sourceUrl = getString(formData, "source_url") || null;
  const evidenceType = getString(formData, "evidence_type") || "url";
  const riskClassification =
    getString(formData, "risk_classification") ||
    "Potentially manipulated / requires verification";
  const notes = getString(formData, "notes") || null;
  const file = formData.get("file");
  let filePath: string | null = null;

  if (!title) {
    throw new Error("Evidence title is required.");
  }

  if (file instanceof File && file.size > 0) {
    const path = `${context.profile.organization_id}/${context.user.id}/evidence-${crypto.randomUUID()}-${safeFileName(file.name)}`;
    const { error } = await context.supabase.storage
      .from(storageBucket)
      .upload(path, file, {
        contentType: file.type || "application/octet-stream",
      });

    if (error) {
      throw new Error(error.message);
    }

    filePath = path;
  }

  const { data, error } = await context.supabase
    .from("evidence_items")
    .insert({
      organization_id: context.profile.organization_id,
      created_by: context.user.id,
      title,
      source_url: sourceUrl,
      file_path: filePath,
      evidence_type: evidenceType,
      risk_classification: riskClassification,
      notes,
    })
    .select("id")
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? "Unable to create evidence item.");
  }

  await context.supabase.from("audit_logs").insert({
    organization_id: context.profile.organization_id,
    actor_id: context.user.id,
    actor_name: context.profile.full_name,
    actor_role: context.profile.role,
    action: "evidence.created",
    entity_type: "evidence_item",
    entity_id: data.id,
    metadata: { risk_classification: riskClassification },
  });

  await context.supabase.from("vault_items").insert({
    organization_id: context.profile.organization_id,
    created_by: context.user.id,
    title: `Evidence packet: ${title}`,
    record_type: "evidence_packet",
    entity_type: "evidence_item",
    entity_id: data.id,
    summary: riskClassification,
    file_path: filePath,
  });

  revalidatePath("/evidence");
}
