"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth";
import {
  buildMcmcPacket,
  generateReferenceCode,
  totalCost,
  type PacketInput,
} from "@/lib/mcmc/packet";
import type { AnalysisReport, Creative } from "@/lib/types";

function getString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function getNumber(formData: FormData, key: string) {
  const raw = getString(formData, key);
  if (!raw) return null;

  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function createMcmcPacket(formData: FormData) {
  const context = await requireUser();

  const creativeId = getString(formData, "creative_id") || null;
  const mcmcItemId = getString(formData, "mcmc_item_id") || null;
  const applicantType = getString(formData, "applicant_type") === "party" ? "party" : "candidate";

  let creative: Creative | null = null;
  let analysisId: string | null = null;
  let report: AnalysisReport | null = null;

  if (creativeId) {
    const [creativeResult, analysisResult] = await Promise.all([
      context.supabase.from("creatives").select("*").eq("id", creativeId).maybeSingle(),
      context.supabase
        .from("analysis_results")
        .select("id, report")
        .eq("creative_id", creativeId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    creative = (creativeResult.data as Creative | null) ?? null;
    analysisId = (analysisResult.data as { id: string } | null)?.id ?? null;
    report = (analysisResult.data as { report: AnalysisReport } | null)?.report ?? null;
  }

  const productionCost = getNumber(formData, "production_cost");
  const telecastCost = getNumber(formData, "telecast_cost");
  const language = getString(formData, "language") || creative?.detected_language || creative?.language || null;

  const packetInput: PacketInput = {
    referenceCode: generateReferenceCode(),
    applicantType,
    applicantName: getString(formData, "applicant_name") || null,
    applicantDesignation: getString(formData, "applicant_designation") || null,
    applicantAddress: getString(formData, "applicant_address") || null,
    applicantPhone: getString(formData, "applicant_phone") || null,
    applicantEmail: getString(formData, "applicant_email") || null,
    candidateName: getString(formData, "candidate_name") || null,
    partyName: getString(formData, "party_name") || null,
    constituency: getString(formData, "constituency") || null,
    electionName: getString(formData, "election_name") || null,
    broadcastChannels: getString(formData, "broadcast_channels") || null,
    proposedTelecastDates: getString(formData, "proposed_telecast_dates") || null,
    durationSeconds: getNumber(formData, "duration_seconds"),
    language,
    productionCost,
    telecastCost,
    // Prefer the text the team typed; fall back to what was extracted from the
    // media so a vernacular video does not need retyping.
    scriptText:
      getString(formData, "script_text") ||
      creative?.extracted_text ||
      creative?.raw_text ||
      null,
    transcriptText: creative?.transcript || null,
    englishGloss: creative?.english_gloss || null,
    creativeTitle: creative?.title ?? (getString(formData, "title") || null),
    sourceType: creative?.source_type ?? null,
    report,
  };

  const packet = buildMcmcPacket(packetInput);

  const { data, error } = await context.supabase
    .from("mcmc_packets")
    .insert({
      organization_id: context.profile.organization_id,
      created_by: context.user.id,
      mcmc_item_id: mcmcItemId,
      creative_id: creativeId,
      analysis_result_id: analysisId,
      reference_code: packet.reference_code,
      applicant_name: packetInput.applicantName,
      applicant_designation: packetInput.applicantDesignation,
      applicant_address: packetInput.applicantAddress,
      applicant_phone: packetInput.applicantPhone,
      applicant_email: packetInput.applicantEmail,
      candidate_name: packetInput.candidateName,
      party_name: packetInput.partyName,
      constituency: packetInput.constituency,
      election_name: packetInput.electionName,
      broadcast_channels: packetInput.broadcastChannels,
      proposed_telecast_dates: packetInput.proposedTelecastDates,
      duration_seconds: packetInput.durationSeconds,
      language: packetInput.language,
      production_cost: productionCost,
      telecast_cost: telecastCost,
      total_cost: totalCost(productionCost, telecastCost),
      script_text: packetInput.scriptText,
      transcript_text: packetInput.transcriptText,
      declarations: packet.declarations,
      checklist: packet.checklist,
      packet,
      status: "draft",
    })
    .select("id")
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? "Unable to create MCMC packet.");
  }

  await context.supabase.from("audit_logs").insert({
    organization_id: context.profile.organization_id,
    actor_id: context.user.id,
    actor_name: context.profile.full_name,
    actor_role: context.profile.role,
    action: "mcmc_packet.created",
    entity_type: "mcmc_packet",
    entity_id: data.id,
    metadata: {
      reference_code: packet.reference_code,
      submit_to: packet.submit_to,
      creative_id: creativeId,
    },
  });

  await context.supabase.from("vault_items").insert({
    organization_id: context.profile.organization_id,
    created_by: context.user.id,
    title: `MCMC packet: ${packet.reference_code}`,
    record_type: "mcmc_packet",
    entity_type: "mcmc_packet",
    entity_id: data.id,
    summary: `Prepared for ${packet.submit_to}. Human submission and certification required.`,
  });

  redirect(`/mcmc/packets/${data.id}`);
}

export async function updatePacketStatus(formData: FormData) {
  const context = await requireUser();

  const id = getString(formData, "id");
  const status = getString(formData, "status");
  const certificateNumber = getString(formData, "certificate_number") || null;
  const notes = getString(formData, "notes") || null;

  if (!id || !status) {
    throw new Error("Invalid packet status update.");
  }

  await context.supabase
    .from("mcmc_packets")
    .update({
      status,
      certificate_number: certificateNumber,
      notes,
      // Stamp the submission date once; moving on to certified or rejected
      // must not erase when it was filed.
      ...(status === "submitted" ? { submitted_at: new Date().toISOString() } : {}),
    })
    .eq("id", id);

  await context.supabase.from("audit_logs").insert({
    organization_id: context.profile.organization_id,
    actor_id: context.user.id,
    actor_name: context.profile.full_name,
    actor_role: context.profile.role,
    action: "mcmc_packet.status_updated",
    entity_type: "mcmc_packet",
    entity_id: id,
    metadata: { status, certificate_number: certificateNumber },
  });

  revalidatePath(`/mcmc/packets/${id}`);
  revalidatePath("/mcmc/packets");
}
