"use server";

import { redirect } from "next/navigation";

import { requireUser } from "@/lib/auth";
import { ingestCreative, sourceTypeFromMimeType } from "@/lib/creatives/ingest";

function getString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

/** Guards a single submission against an accidental whole-folder drop. */
const maxFilesPerBatch = 25;

export async function createBulkBatch(formData: FormData) {
  const context = await requireUser();

  const files = formData
    .getAll("files")
    .filter((entry): entry is File => entry instanceof File && entry.size > 0);

  if (files.length === 0) {
    throw new Error("Choose at least one file to analyze.");
  }

  if (files.length > maxFilesPerBatch) {
    throw new Error(
      `Submit at most ${maxFilesPerBatch} files per batch. Split larger drops into several batches.`,
    );
  }

  const label = getString(formData, "label") || `Bulk upload (${files.length} files)`;
  const language = getString(formData, "language") || null;
  const description = getString(formData, "description") || null;

  const { data: batch, error: batchError } = await context.supabase
    .from("creative_batches")
    .insert({
      organization_id: context.profile.organization_id,
      created_by: context.user.id,
      label,
      source_channel: "bulk",
      total_count: files.length,
      status: "processing",
    })
    .select("id")
    .single();

  if (batchError || !batch) {
    throw new Error(batchError?.message ?? "Unable to create the batch.");
  }

  let processed = 0;
  let failed = 0;
  let highRisk = 0;
  const errors: string[] = [];

  // Sequential on purpose: each creative runs media extraction plus a
  // compliance call, and firing 25 of those at a provider at once is the
  // fastest way to get rate limited mid-batch.
  for (const file of files) {
    try {
      const result = await ingestCreative({
        supabase: context.supabase,
        organizationId: context.profile.organization_id,
        userId: context.user.id,
        actorName: context.profile.full_name,
        actorRole: context.profile.role,
        title: file.name.replace(/\.[^.]+$/, "").slice(0, 120) || "Untitled creative",
        description,
        language,
        sourceType: sourceTypeFromMimeType(file.type, file.name) ?? "image",
        file: {
          body: file,
          name: file.name,
          contentType: file.type || "application/octet-stream",
        },
        intakeChannel: "bulk",
        batchId: batch.id,
      });

      processed += 1;
      if (result.report.risk_level === "high") highRisk += 1;
    } catch (error) {
      failed += 1;
      errors.push(
        `${file.name}: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    }

    // Update as we go so the batch page is meaningful while a long batch runs.
    await context.supabase
      .from("creative_batches")
      .update({
        processed_count: processed,
        failed_count: failed,
        high_risk_count: highRisk,
      })
      .eq("id", batch.id);
  }

  await context.supabase
    .from("creative_batches")
    .update({
      processed_count: processed,
      failed_count: failed,
      high_risk_count: highRisk,
      status: failed === 0 ? "completed" : processed === 0 ? "failed" : "completed_with_errors",
      error_summary: errors.length > 0 ? errors.slice(0, 20).join("\n") : null,
    })
    .eq("id", batch.id);

  await context.supabase.from("audit_logs").insert({
    organization_id: context.profile.organization_id,
    actor_id: context.user.id,
    actor_name: context.profile.full_name,
    actor_role: context.profile.role,
    action: "creative_batch.completed",
    entity_type: "creative_batch",
    entity_id: batch.id,
    metadata: {
      total: files.length,
      processed,
      failed,
      high_risk: highRisk,
    },
  });

  redirect(`/creatives/bulk/${batch.id}`);
}
