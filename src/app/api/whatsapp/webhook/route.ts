import { NextResponse, type NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";

import { formatRiskCard, reportUrlFor } from "@/lib/creatives/risk-card";
import { ingestCreative, sourceTypeFromMimeType } from "@/lib/creatives/ingest";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { SourceType } from "@/lib/types";
import {
  captionOf,
  downloadWhatsAppMedia,
  extractInboundMessages,
  getWhatsAppConfig,
  mediaIdOf,
  normalizePhoneNumber,
  sendWhatsAppText,
  verifyWhatsAppSignature,
  type WhatsAppConfig,
  type WhatsAppInboundMessage,
  type WhatsAppWebhookPayload,
} from "@/lib/whatsapp/client";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Analysis runs inline before the reply is sent, so allow for media
// extraction plus the compliance call.
export const maxDuration = 300;

type IntakeLink = {
  id: string;
  organization_id: string;
  created_by: string | null;
  display_name: string | null;
};

/**
 * Meta's subscription handshake.
 */
export async function GET(request: NextRequest) {
  const config = getWhatsAppConfig();

  if (!config) {
    return new NextResponse("WhatsApp intake is not configured.", { status: 503 });
  }

  const params = request.nextUrl.searchParams;
  const mode = params.get("hub.mode");
  const token = params.get("hub.verify_token");
  const challenge = params.get("hub.challenge");

  if (mode === "subscribe" && token === config.verifyToken && challenge) {
    return new NextResponse(challenge, {
      status: 200,
      headers: { "content-type": "text/plain" },
    });
  }

  return new NextResponse("Verification failed.", { status: 403 });
}

export async function POST(request: NextRequest) {
  const config = getWhatsAppConfig();

  if (!config) {
    return new NextResponse("WhatsApp intake is not configured.", { status: 503 });
  }

  const rawBody = await request.text();

  if (
    !verifyWhatsAppSignature({
      rawBody,
      signatureHeader: request.headers.get("x-hub-signature-256"),
      appSecret: config.appSecret,
    })
  ) {
    return new NextResponse("Invalid signature.", { status: 401 });
  }

  const admin = createSupabaseAdminClient();

  if (!admin) {
    return new NextResponse("Service role key is not configured.", { status: 503 });
  }

  let payload: WhatsAppWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as WhatsAppWebhookPayload;
  } catch {
    return new NextResponse("Malformed payload.", { status: 400 });
  }

  for (const { message } of extractInboundMessages(payload)) {
    // Meta retries a delivery it does not get a fast 200 for. Claiming the
    // message id first means a retry is a no-op rather than a second analysis.
    const claimed = await claimMessage({ admin, message });
    if (!claimed) continue;

    try {
      await handleMessage({ admin, config, message });
    } catch (error) {
      await admin
        .from("whatsapp_messages")
        .update({
          status: "failed",
          error_message: error instanceof Error ? error.message : "Unknown error",
        })
        .eq("wa_message_id", message.id);
    }
  }

  // Always acknowledge: a non-200 makes Meta redeliver the same batch.
  return NextResponse.json({ received: true });
}

async function claimMessage({
  admin,
  message,
}: {
  admin: SupabaseClient;
  message: WhatsAppInboundMessage;
}) {
  const { error } = await admin.from("whatsapp_messages").insert({
    wa_message_id: message.id,
    from_phone: normalizePhoneNumber(message.from),
    direction: "inbound",
    message_type: message.type,
    body: captionOf(message),
    status: "processing",
  });

  // A unique violation means this delivery is a retry of one already handled.
  return !error;
}

async function handleMessage({
  admin,
  config,
  message,
}: {
  admin: SupabaseClient;
  config: WhatsAppConfig;
  message: WhatsAppInboundMessage;
}) {
  const fromPhone = normalizePhoneNumber(message.from);

  const { data: link } = await admin
    .from("whatsapp_intake_links")
    .select("id, organization_id, created_by, display_name")
    .eq("phone_number", fromPhone)
    .eq("active", true)
    .maybeSingle<IntakeLink>();

  if (!link) {
    await admin
      .from("whatsapp_messages")
      .update({ status: "ignored", error_message: "Sender is not registered for intake." })
      .eq("wa_message_id", message.id);

    await sendWhatsAppText({
      config,
      to: message.from,
      body: "This number is not registered with a Campaign Compliance AI Desk workspace. Ask your compliance admin to add it under Settings → WhatsApp intake.",
    });

    return;
  }

  const actingUserId = link.created_by ?? (await firstOrganizationAdmin(admin, link.organization_id));

  if (!actingUserId) {
    await admin
      .from("whatsapp_messages")
      .update({
        organization_id: link.organization_id,
        status: "failed",
        error_message: "No owning user is available for this workspace.",
      })
      .eq("wa_message_id", message.id);

    return;
  }

  const caption = captionOf(message);
  const mediaId = mediaIdOf(message);

  if (!mediaId && !caption?.trim()) {
    await admin
      .from("whatsapp_messages")
      .update({ organization_id: link.organization_id, status: "ignored" })
      .eq("wa_message_id", message.id);

    await sendWhatsAppText({
      config,
      to: message.from,
      body: "Send a poster, video, audio clip, PDF, or the caption text you plan to publish, and you will get a compliance risk card back.",
    });

    return;
  }

  let file = null;
  let sourceType: SourceType = "text";

  if (mediaId) {
    const media = await downloadWhatsAppMedia({ config, mediaId });

    if (!media) {
      await admin
        .from("whatsapp_messages")
        .update({
          organization_id: link.organization_id,
          status: "failed",
          error_message: "Media could not be downloaded from WhatsApp.",
        })
        .eq("wa_message_id", message.id);

      await sendWhatsAppText({
        config,
        to: message.from,
        body: "That attachment could not be downloaded. Please send it again.",
      });

      return;
    }

    sourceType = sourceTypeFromMimeType(media.contentType, media.fileName) ?? "image";
    file = {
      body: media.body,
      name: media.fileName,
      contentType: media.contentType,
    };
  }

  const title = buildTitle({ caption, sourceType, senderName: link.display_name });

  const result = await ingestCreative({
    supabase: admin,
    organizationId: link.organization_id,
    userId: actingUserId,
    actorName: link.display_name ?? `WhatsApp ${fromPhone}`,
    actorRole: "whatsapp_intake",
    title,
    description: `Submitted over WhatsApp by ${fromPhone}`,
    rawText: caption,
    sourceType,
    file,
    intakeChannel: "whatsapp",
  });

  await admin
    .from("whatsapp_messages")
    .update({
      organization_id: link.organization_id,
      creative_id: result.creativeId,
      status: "analyzed",
    })
    .eq("wa_message_id", message.id);

  const sent = await sendWhatsAppText({
    config,
    to: message.from,
    body: formatRiskCard({
      title: result.title,
      report: result.report,
      reportUrl: reportUrlFor(result.creativeId),
      detectedLanguage: result.detectedLanguage,
    }),
  });

  await admin
    .from("whatsapp_messages")
    .update({
      status: sent.ok ? "replied" : "failed",
      error_message: sent.ok ? null : sent.error,
    })
    .eq("wa_message_id", message.id);

  await admin
    .from("whatsapp_intake_links")
    .update({ last_message_at: new Date().toISOString() })
    .eq("id", link.id);
}

function buildTitle({
  caption,
  sourceType,
  senderName,
}: {
  caption: string | null;
  sourceType: SourceType;
  senderName: string | null;
}) {
  const trimmed = caption?.trim();

  if (trimmed) {
    const firstLine = trimmed.split("\n")[0];
    return firstLine.length > 90 ? `${firstLine.slice(0, 87)}...` : firstLine;
  }

  return `WhatsApp ${sourceType}${senderName ? ` from ${senderName}` : ""}`;
}

async function firstOrganizationAdmin(admin: SupabaseClient, organizationId: string) {
  const { data } = await admin
    .from("profiles")
    .select("id")
    .eq("organization_id", organizationId)
    .in("role", ["admin", "manager"])
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle<{ id: string }>();

  return data?.id ?? null;
}
