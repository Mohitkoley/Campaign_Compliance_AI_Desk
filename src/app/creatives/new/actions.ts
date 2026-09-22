"use server";

import { redirect } from "next/navigation";

import { requireUser } from "@/lib/auth";
import { ingestCreative, sourceTypeFromMimeType } from "@/lib/creatives/ingest";
import type { SourceType } from "@/lib/types";

function getString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export async function createCreative(formData: FormData) {
  const context = await requireUser();

  if (!context.configured) {
    redirect("/login");
  }

  const title = getString(formData, "title") || "Untitled creative";
  const submittedSourceType = (getString(formData, "source_type") || "text") as SourceType;
  const file = formData.get("file");
  const hasFile = file instanceof File && file.size > 0;

  const result = await ingestCreative({
    supabase: context.supabase,
    organizationId: context.profile.organization_id,
    userId: context.user.id,
    actorName: context.profile.full_name,
    actorRole: context.profile.role,
    title,
    description: getString(formData, "description") || null,
    rawText: getString(formData, "raw_text") || null,
    language: getString(formData, "language") || null,
    sourceType: hasFile
      ? (sourceTypeFromMimeType(file.type, file.name) ?? submittedSourceType)
      : submittedSourceType,
    file: hasFile
      ? {
          body: file,
          name: file.name,
          contentType: file.type || "application/octet-stream",
        }
      : null,
    intakeChannel: "web",
  });

  redirect(`/creatives/${result.creativeId}/report`);
}
