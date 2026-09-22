"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth";
import {
  buildComplaintPacket,
  generateComplaintCode,
  type ComplaintPacketInput,
  type ComplaintType,
} from "@/lib/complaints/packet";
import { appendAuditEntry } from "@/lib/evidence/integrity";
import { recordUsage } from "@/lib/usage/meter";

function getString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

const allowedComplaintTypes: ComplaintType[] = [
  "platform_impersonation",
  "platform_manipulated_media",
  "eci_complaint",
  "legal_notice_facts",
];

type ForensicsRow = {
  id: string;
  evidence_item_id: string | null;
  subject_name: string | null;
  source_url: string | null;
  media_type: string | null;
  content_hash: string | null;
  observed_at: string | null;
  manipulation_indication: string | null;
  impersonation_indication: string | null;
  confidence_note: string | null;
  signals: Array<{ category: string; observation: string; weight: string }> | null;
  created_at: string;
  official_handles: { handle: string } | { handle: string }[] | null;
  evidence_items: { title: string | null } | { title: string | null }[] | null;
};

function firstOf<T>(value: T | T[] | null): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

export async function createComplaintPacket(formData: FormData) {
  const context = await requireUser();

  const forensicsCheckId = getString(formData, "forensics_check_id");

  if (!forensicsCheckId) {
    throw new Error("Choose the assessment this complaint is based on.");
  }

  const complaintTypes = (formData.getAll("complaint_types") as string[]).filter(
    (type): type is ComplaintType => allowedComplaintTypes.includes(type as ComplaintType),
  );

  if (complaintTypes.length === 0) {
    throw new Error("Choose at least one document to prepare.");
  }

  const { data: checkData } = await context.supabase
    .from("media_forensics_checks")
    .select(
      "id, evidence_item_id, subject_name, source_url, media_type, content_hash, observed_at, manipulation_indication, impersonation_indication, confidence_note, signals, created_at, official_handles(handle), evidence_items(title)",
    )
    .eq("id", forensicsCheckId)
    .maybeSingle();

  const check = checkData as ForensicsRow | null;

  if (!check) {
    throw new Error("Assessment not found.");
  }

  // A packet built on an assessment that found nothing would be a complaint
  // with no stated basis, which is worse for the client than no packet.
  const indicatesSomething =
    ["possible_indication", "strong_indication", "weak_indication"].includes(
      check.manipulation_indication ?? "",
    ) ||
    ["possible_indication", "strong_indication"].includes(
      check.impersonation_indication ?? "",
    );

  if (!indicatesSomething) {
    throw new Error(
      "This assessment recorded no indication of manipulation or impersonation. Have a reviewer look at the media directly before preparing a complaint.",
    );
  }

  const observedAtInput = getString(formData, "observed_at");

  const packetInput: ComplaintPacketInput = {
    referenceCode: generateComplaintCode(),
    complainantName: getString(formData, "complainant_name") || null,
    complainantDesignation: getString(formData, "complainant_designation") || null,
    complainantAddress: getString(formData, "complainant_address") || null,
    complainantPhone: getString(formData, "complainant_phone") || null,
    complainantEmail: getString(formData, "complainant_email") || null,
    subjectName: getString(formData, "subject_name") || check.subject_name,
    partyName: getString(formData, "party_name") || null,
    constituency: getString(formData, "constituency") || null,
    platform: getString(formData, "platform") || null,
    contentUrl: getString(formData, "content_url") || check.source_url,
    postingHandle: getString(formData, "posting_handle") || null,
    observedAt: observedAtInput
      ? new Date(observedAtInput).toISOString()
      : check.observed_at,
    capturedAt: check.created_at,
    reachNote: getString(formData, "reach_note") || null,
    mediaTitle: firstOf(check.evidence_items)?.title ?? null,
    mediaType: check.media_type,
    contentHash: check.content_hash,
    manipulationIndication: check.manipulation_indication,
    impersonationIndication: check.impersonation_indication,
    confidenceNote: check.confidence_note,
    signals: check.signals ?? [],
    matchedHandle: firstOf(check.official_handles)?.handle ?? null,
    complaintTypes,
  };

  const packet = buildComplaintPacket(packetInput);

  const { data, error } = await context.supabase
    .from("complaint_packets")
    .insert({
      organization_id: context.profile.organization_id,
      created_by: context.user.id,
      forensics_check_id: check.id,
      evidence_item_id: check.evidence_item_id,
      reference_code: packet.reference_code,
      complainant_name: packetInput.complainantName,
      complainant_designation: packetInput.complainantDesignation,
      complainant_address: packetInput.complainantAddress,
      complainant_phone: packetInput.complainantPhone,
      complainant_email: packetInput.complainantEmail,
      subject_name: packetInput.subjectName,
      party_name: packetInput.partyName,
      constituency: packetInput.constituency,
      platform: packetInput.platform,
      content_url: packetInput.contentUrl,
      posting_handle: packetInput.postingHandle,
      observed_at: packetInput.observedAt,
      reach_note: packetInput.reachNote,
      complaint_types: complaintTypes,
      packet,
      status: "draft",
    })
    .select("id")
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? "Unable to create the complaint packet.");
  }

  await appendAuditEntry({
    supabase: context.supabase,
    entry: {
      organization_id: context.profile.organization_id,
      actor_id: context.user.id,
      actor_name: context.profile.full_name,
      actor_role: context.profile.role,
      action: "complaint_packet.created",
      entity_type: "complaint_packet",
      entity_id: data.id,
      metadata: {
        reference_code: packet.reference_code,
        complaint_types: complaintTypes,
        forensics_check_id: check.id,
        content_hash: check.content_hash,
      },
    },
  });

  await context.supabase.from("vault_items").insert({
    organization_id: context.profile.organization_id,
    created_by: context.user.id,
    title: `Complaint packet: ${packet.reference_code}`,
    record_type: "complaint_packet",
    entity_type: "complaint_packet",
    entity_id: data.id,
    summary:
      "Prepared for human review and filing. Contains indications requiring verification, not findings of fact.",
  });

  await recordUsage({
    supabase: context.supabase,
    organizationId: context.profile.organization_id,
    userId: context.user.id,
    events: [
      {
        eventType: "packet_generated",
        entityType: "complaint_packet",
        entityId: data.id,
        metadata: { complaint_types: complaintTypes },
      },
    ],
  });

  redirect(`/evidence/complaints/${data.id}`);
}

export async function updateComplaintStatus(formData: FormData) {
  const context = await requireUser();

  const id = getString(formData, "id");
  const status = getString(formData, "status");
  const referenceNumber = getString(formData, "reference_number") || null;
  const notes = getString(formData, "notes") || null;

  if (!id || !status) {
    throw new Error("Invalid complaint status update.");
  }

  await context.supabase
    .from("complaint_packets")
    .update({
      status,
      reference_number: referenceNumber,
      notes,
      // Stamp the filing date once; moving on to acknowledged or resolved
      // must not erase when it was filed.
      ...(status === "filed" ? { filed_at: new Date().toISOString() } : {}),
    })
    .eq("id", id);

  await appendAuditEntry({
    supabase: context.supabase,
    entry: {
      organization_id: context.profile.organization_id,
      actor_id: context.user.id,
      actor_name: context.profile.full_name,
      actor_role: context.profile.role,
      action: "complaint_packet.status_updated",
      entity_type: "complaint_packet",
      entity_id: id,
      metadata: { status, reference_number: referenceNumber },
    },
  });

  revalidatePath(`/evidence/complaints/${id}`);
  revalidatePath("/evidence/complaints");
}
