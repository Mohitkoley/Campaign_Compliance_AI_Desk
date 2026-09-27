"use server";

import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth";
import { appendAuditEntry } from "@/lib/evidence/integrity";
import { dispatchNotifications } from "@/lib/notifications/dispatch";

function text(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function urls(formData: FormData, key: string) {
  return text(formData, key)
    .split(/\r?\n/)
    .map((url) => url.trim())
    .filter((url) => /^https?:\/\//i.test(url))
    .slice(0, 10);
}

export async function createIncident(formData: FormData) {
  const context = await requireUser();
  const title = text(formData, "title");
  const summary = text(formData, "summary") || null;
  const priority = text(formData, "priority") || "medium";
  const claimId = text(formData, "claim_id");
  const matchId = text(formData, "match_id");

  if (!title) throw new Error("Give the incident a clear title.");
  if (!['low', 'medium', 'high', 'urgent'].includes(priority)) throw new Error("Choose a valid priority.");

  const { data: incident, error } = await context.supabase
    .from("monitoring_incidents")
    .insert({
      organization_id: context.profile.organization_id,
      opened_by: context.user.id,
      title,
      summary,
      priority,
    })
    .select("id")
    .single();
  if (error || !incident) throw new Error(error?.message ?? "Unable to create incident.");

  const items: Array<{ organization_id: string; incident_id: string; entity_type: string; entity_id: string; added_by: string }> = [];
  if (claimId) {
    const { data: claim } = await context.supabase
      .from("public_content_claims")
      .select("id, observed_content_id")
      .eq("id", claimId)
      .eq("organization_id", context.profile.organization_id)
      .maybeSingle<{ id: string; observed_content_id: string }>();
    if (claim) {
      items.push({ organization_id: context.profile.organization_id, incident_id: incident.id, entity_type: "public_content_claim", entity_id: claim.id, added_by: context.user.id });
      items.push({ organization_id: context.profile.organization_id, incident_id: incident.id, entity_type: "observed_public_content", entity_id: claim.observed_content_id, added_by: context.user.id });
    }
  }
  if (matchId) {
    const { data: match } = await context.supabase
      .from("monitoring_matches")
      .select("id, content_one_id, content_two_id")
      .eq("id", matchId)
      .eq("organization_id", context.profile.organization_id)
      .maybeSingle<{ id: string; content_one_id: string; content_two_id: string }>();
    if (match) {
      items.push({ organization_id: context.profile.organization_id, incident_id: incident.id, entity_type: "monitoring_match", entity_id: match.id, added_by: context.user.id });
      items.push({ organization_id: context.profile.organization_id, incident_id: incident.id, entity_type: "observed_public_content", entity_id: match.content_one_id, added_by: context.user.id });
      items.push({ organization_id: context.profile.organization_id, incident_id: incident.id, entity_type: "observed_public_content", entity_id: match.content_two_id, added_by: context.user.id });
    }
  }
  if (items.length) await context.supabase.from("monitoring_incident_items").upsert(items, { onConflict: "incident_id,entity_type,entity_id", ignoreDuplicates: true });

  await appendAuditEntry({
    supabase: context.supabase,
    entry: {
      organization_id: context.profile.organization_id,
      actor_id: context.user.id,
      actor_name: context.profile.full_name,
      actor_role: context.profile.role,
      action: "monitoring.incident_opened",
      entity_type: "monitoring_incident",
      entity_id: incident.id,
      metadata: { priority, linked_item_count: items.length },
    },
  });
  await dispatchNotifications({
    supabase: context.supabase,
    organizationId: context.profile.organization_id,
    eventType: "monitoring_incident_opened",
    payload: {
      subject: `Public-content incident opened: ${title}`,
      body: summary ?? "A reviewer opened a public-content incident.",
      entityType: "monitoring_incident",
      entityId: incident.id,
      riskLevel: priority === "urgent" || priority === "high" ? "high" : "medium",
      categories: ["public_content_incident"],
    },
  });
  revalidatePath("/monitoring");
  revalidatePath("/monitoring/incidents");
  revalidatePath("/monitoring/triage");
}

export async function updateIncidentStatus(formData: FormData) {
  const context = await requireUser();
  const id = text(formData, "incident_id");
  const status = text(formData, "status");
  if (!id || !['open', 'investigating', 'awaiting_evidence', 'legal_review', 'closed'].includes(status)) {
    throw new Error("Choose a valid incident status.");
  }
  const update = { status, closed_at: status === "closed" ? new Date().toISOString() : null };
  const { data: incident, error } = await context.supabase
    .from("monitoring_incidents")
    .update(update)
    .eq("id", id)
    .eq("organization_id", context.profile.organization_id)
    .is("archived_at", null)
    .select("id, title, priority")
    .maybeSingle<{ id: string; title: string; priority: string }>();
  if (error || !incident) throw new Error(error?.message ?? "Incident was not found.");

  await appendAuditEntry({ supabase: context.supabase, entry: {
    organization_id: context.profile.organization_id, actor_id: context.user.id, actor_name: context.profile.full_name, actor_role: context.profile.role,
    action: "monitoring.incident_status_changed", entity_type: "monitoring_incident", entity_id: id, metadata: { status },
  }});
  if (status === "legal_review") {
    await dispatchNotifications({
      supabase: context.supabase, organizationId: context.profile.organization_id, eventType: "monitoring_incident_escalated",
      payload: { subject: `Incident escalated for legal review: ${incident.title}`, body: "A reviewer requested legal review. Open the incident to inspect linked evidence.", entityType: "monitoring_incident", entityId: id, riskLevel: "high", categories: ["public_content_incident"] },
    });
  }
  revalidatePath("/monitoring/incidents");
  revalidatePath(`/monitoring/incidents/${id}`);
  revalidatePath("/monitoring/triage");
}

export async function updateIncidentDetails(formData: FormData) {
  const context = await requireUser();
  const id = text(formData, "incident_id");
  const title = text(formData, "title");
  const summary = text(formData, "summary") || null;
  const priority = text(formData, "priority");
  if (!id || !title || !['low', 'medium', 'high', 'urgent'].includes(priority)) throw new Error("Provide an incident title and valid priority.");
  const { error } = await context.supabase.from("monitoring_incidents").update({ title, summary, priority }).eq("id", id).eq("organization_id", context.profile.organization_id).is("archived_at", null);
  if (error) throw new Error(error.message);
  await appendAuditEntry({ supabase: context.supabase, entry: { organization_id: context.profile.organization_id, actor_id: context.user.id, actor_name: context.profile.full_name, actor_role: context.profile.role, action: "monitoring.incident_updated", entity_type: "monitoring_incident", entity_id: id, metadata: { priority } } });
  revalidatePath("/monitoring/incidents");
  revalidatePath(`/monitoring/incidents/${id}`);
  revalidatePath("/monitoring/triage");
}

export async function archiveIncident(formData: FormData) {
  const context = await requireUser();
  const id = text(formData, "incident_id");
  if (!id) throw new Error("Incident is required.");
  const { error } = await context.supabase.from("monitoring_incidents").update({ status: "closed", closed_at: new Date().toISOString(), archived_at: new Date().toISOString(), archived_by: context.user.id }).eq("id", id).eq("organization_id", context.profile.organization_id).is("archived_at", null);
  if (error) throw new Error(error.message);
  await appendAuditEntry({ supabase: context.supabase, entry: { organization_id: context.profile.organization_id, actor_id: context.user.id, actor_name: context.profile.full_name, actor_role: context.profile.role, action: "monitoring.incident_archived", entity_type: "monitoring_incident", entity_id: id, metadata: {} } });
  revalidatePath("/monitoring/incidents");
  revalidatePath("/monitoring/triage");
}

export async function addIncidentNote(formData: FormData) {
  const context = await requireUser();
  const incidentId = text(formData, "incident_id");
  const note = text(formData, "note");
  if (!incidentId || !note) throw new Error("An incident note is required.");
  const { error } = await context.supabase.from("monitoring_case_notes").insert({
    organization_id: context.profile.organization_id, incident_id: incidentId, author_id: context.user.id,
    author_name: context.profile.full_name, author_role: context.profile.role, note, evidence_urls: urls(formData, "evidence_urls"),
  });
  if (error) throw new Error(error.message);
  revalidatePath(`/monitoring/incidents/${incidentId}`);
}

export async function attachIncidentRecord(formData: FormData) {
  const context = await requireUser();
  const incidentId = text(formData, "incident_id");
  const [entityType = "", entityId = ""] = text(formData, "entity_ref").split(":", 2);
  const tableByType: Record<string, string> = {
    evidence_item: "evidence_items",
    media_forensics_check: "media_forensics_checks",
  };
  const table = tableByType[entityType];
  if (!incidentId || !entityId || !table) throw new Error("Choose an evidence record to attach.");

  const { data: source } = await context.supabase
    .from(table)
    .select("id")
    .eq("id", entityId)
    .eq("organization_id", context.profile.organization_id)
    .maybeSingle<{ id: string }>();
  if (!source) throw new Error("That evidence record is not available in this workspace.");

  const { error } = await context.supabase.from("monitoring_incident_items").upsert({
    organization_id: context.profile.organization_id,
    incident_id: incidentId,
    entity_type: entityType,
    entity_id: entityId,
    added_by: context.user.id,
  }, { onConflict: "incident_id,entity_type,entity_id", ignoreDuplicates: true });
  if (error) throw new Error(error.message);
  revalidatePath(`/monitoring/incidents/${incidentId}`);
}

export async function reviewMonitoringMatch(formData: FormData) {
  const context = await requireUser();
  const matchId = text(formData, "match_id");
  const matchStatus = text(formData, "match_status");
  if (!matchId || !['confirmed', 'rejected'].includes(matchStatus)) throw new Error("Choose a match decision.");
  const { error } = await context.supabase.from("monitoring_matches").update({
    match_status: matchStatus, reviewed_by: context.user.id, reviewed_at: new Date().toISOString(),
  }).eq("id", matchId).eq("organization_id", context.profile.organization_id);
  if (error) throw new Error(error.message);
  revalidatePath("/monitoring/triage");
  revalidatePath("/monitoring/incidents");
}
