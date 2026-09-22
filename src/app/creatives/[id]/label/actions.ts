"use server";

import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth";
import { storageBucket } from "@/lib/env";
import { safeFileName } from "@/lib/utils";

/** Matches what the browser canvas produces, and nothing else. */
const dataUrlPattern = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/;

/** Generous ceiling for a labelled PNG, below the bucket's 50MB limit. */
const maxLabelledBytes = 25 * 1024 * 1024;

export async function saveLabelledCreative({
  creativeId,
  dataUrl,
  labelText,
  position,
  disclosure,
  coveragePercent,
  width,
  height,
}: {
  creativeId: string;
  dataUrl: string;
  labelText: string;
  position: "top" | "bottom";
  disclosure: string;
  coveragePercent: number;
  width: number;
  height: number;
}) {
  const context = await requireUser();

  const match = dataUrlPattern.exec(dataUrl);

  if (!match) {
    throw new Error("The labelled image could not be read.");
  }

  const bytes = Buffer.from(match[1], "base64");

  if (bytes.byteLength === 0 || bytes.byteLength > maxLabelledBytes) {
    throw new Error("The labelled image is empty or too large to store.");
  }

  // Confirm the creative belongs to the caller's organization before writing
  // anything under its storage prefix.
  const { data: creative } = await context.supabase
    .from("creatives")
    .select("id, title, file_path")
    .eq("id", creativeId)
    .maybeSingle<{ id: string; title: string | null; file_path: string | null }>();

  if (!creative) {
    throw new Error("Creative not found.");
  }

  const baseName = creative.file_path?.split("/").pop() ?? `${creativeId}.png`;
  const path = `${context.profile.organization_id}/${context.user.id}/labelled-${crypto.randomUUID()}-${safeFileName(baseName.replace(/\.[^.]+$/, ""))}.png`;

  const { error: uploadError } = await context.supabase.storage
    .from(storageBucket)
    .upload(path, bytes, { contentType: "image/png", upsert: false });

  if (uploadError) {
    throw new Error(uploadError.message);
  }

  const { data: asset, error: assetError } = await context.supabase
    .from("label_fix_assets")
    .insert({
      organization_id: context.profile.organization_id,
      created_by: context.user.id,
      creative_id: creativeId,
      file_path: path,
      label_text: labelText,
      label_position: position,
      coverage_percent: coveragePercent,
      disclaimer_text: disclosure || null,
      source_width: width,
      source_height: height,
    })
    .select("id")
    .single();

  if (assetError || !asset) {
    throw new Error(assetError?.message ?? "Unable to record the labelled version.");
  }

  await context.supabase.from("audit_logs").insert({
    organization_id: context.profile.organization_id,
    actor_id: context.user.id,
    actor_name: context.profile.full_name,
    actor_role: context.profile.role,
    action: "creative.label_applied",
    entity_type: "creative",
    entity_id: creativeId,
    metadata: {
      label_text: labelText,
      position,
      coverage_percent: coveragePercent,
      asset_id: asset.id,
    },
  });

  await context.supabase.from("vault_items").insert({
    organization_id: context.profile.organization_id,
    created_by: context.user.id,
    title: `Labelled version: ${creative.title ?? "Untitled creative"}`,
    record_type: "labelled_creative",
    entity_type: "creative",
    entity_id: creativeId,
    summary: `"${labelText}" applied at ${position}, covering ${coveragePercent}% of the image height. Human review still required.`,
    file_path: path,
  });

  revalidatePath(`/creatives/${creativeId}/label`);
  revalidatePath(`/creatives/${creativeId}/report`);
}
