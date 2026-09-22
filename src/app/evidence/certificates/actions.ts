"use server";

import { redirect } from "next/navigation";

import { requireUser } from "@/lib/auth";
import {
  appendAuditEntry,
  generateCertificateCode,
  hashAlgorithm,
  signatureAlgorithm,
  signPayload,
} from "@/lib/evidence/integrity";

function getString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

type CheckRow = {
  id: string;
  content_hash: string | null;
  observed_at: string | null;
  created_at: string;
  subject_name: string | null;
  source_url: string | null;
  media_type: string | null;
  manipulation_indication: string | null;
  impersonation_indication: string | null;
  confidence_note: string | null;
  evidence_items: { title: string | null } | { title: string | null }[] | null;
};

/**
 * Issues an evidence certificate for a forensics check.
 *
 * The certificate states what was preserved, when, and that it has not changed
 * since — facts this system can stand behind. It does not state anything about
 * whether the media is genuine, which this system cannot.
 */
export async function issueCertificate(formData: FormData) {
  const context = await requireUser();
  const checkId = getString(formData, "forensics_check_id");

  if (!checkId) {
    throw new Error("Choose the assessment to certify.");
  }

  const { data } = await context.supabase
    .from("media_forensics_checks")
    .select(
      "id, content_hash, observed_at, created_at, subject_name, source_url, media_type, manipulation_indication, impersonation_indication, confidence_note, evidence_items(title)",
    )
    .eq("id", checkId)
    .maybeSingle();

  const check = data as CheckRow | null;

  if (!check) {
    throw new Error("Assessment not found.");
  }

  if (!check.content_hash) {
    throw new Error(
      "This assessment has no content hash, so there is nothing to certify. It predates hash recording.",
    );
  }

  // Bound the certificate to the audit chain range that existed when it was
  // issued, so a later reader can verify the chain over exactly that window.
  const { data: chainTip } = await context.supabase
    .from("audit_logs")
    .select("chain_index")
    .eq("organization_id", context.profile.organization_id)
    .not("chain_index", "is", null)
    .order("chain_index", { ascending: false })
    .limit(1)
    .maybeSingle<{ chain_index: number | null }>();

  const evidence = Array.isArray(check.evidence_items)
    ? check.evidence_items[0]
    : check.evidence_items;

  const referenceCode = generateCertificateCode();

  const payload = {
    reference_code: referenceCode,
    issued_at: new Date().toISOString(),
    organization_id: context.profile.organization_id,
    entity_type: "media_forensics_check" as const,
    entity_id: check.id,
    media_title: evidence?.title ?? null,
    media_type: check.media_type,
    source_url: check.source_url,
    subject_name: check.subject_name,
    content_hash: check.content_hash,
    hash_algorithm: hashAlgorithm,
    observed_at: check.observed_at,
    captured_at: check.created_at,
    assessment: {
      manipulation_indication: check.manipulation_indication,
      impersonation_indication: check.impersonation_indication,
      confidence_note: check.confidence_note,
    },
    attests:
      "That the file identified by the hash above was received and preserved by this system at the stated time, and has not been altered since.",
    does_not_attest:
      "That the media is authentic, manipulated, or attributable to any person. The assessment recorded here is an indication requiring human verification.",
  };

  const signature = signPayload(payload);

  const { data: certificate, error } = await context.supabase
    .from("evidence_certificates")
    .insert({
      organization_id: context.profile.organization_id,
      created_by: context.user.id,
      reference_code: referenceCode,
      entity_type: "media_forensics_check",
      entity_id: check.id,
      content_hash: check.content_hash,
      hash_algorithm: hashAlgorithm,
      observed_at: check.observed_at,
      captured_at: check.created_at,
      chain_from_index: 0,
      chain_to_index: chainTip?.chain_index ?? null,
      payload,
      payload_signature: signature,
      signature_algorithm: signature ? signatureAlgorithm : null,
    })
    .select("id")
    .single();

  if (error || !certificate) {
    throw new Error(error?.message ?? "Unable to issue the certificate.");
  }

  await appendAuditEntry({
    supabase: context.supabase,
    entry: {
      organization_id: context.profile.organization_id,
      actor_id: context.user.id,
      actor_name: context.profile.full_name,
      actor_role: context.profile.role,
      action: "evidence_certificate.issued",
      entity_type: "evidence_certificate",
      entity_id: certificate.id,
      metadata: {
        reference_code: referenceCode,
        content_hash: check.content_hash,
        signed: Boolean(signature),
      },
    },
  });

  await context.supabase.from("vault_items").insert({
    organization_id: context.profile.organization_id,
    created_by: context.user.id,
    title: `Evidence certificate: ${referenceCode}`,
    record_type: "evidence_certificate",
    entity_type: "evidence_certificate",
    entity_id: certificate.id,
    summary: `SHA-256 ${check.content_hash}. Attests preservation, not authenticity.`,
  });

  redirect(`/evidence/certificates/${certificate.id}`);
}
