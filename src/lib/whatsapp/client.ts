import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * WhatsApp Cloud API client.
 *
 * Campaign teams work inside WhatsApp groups rather than dashboards, so a
 * forwarded poster has to be accepted, analyzed, and answered on the same
 * thread it arrived on.
 */

const graphVersion = process.env.WHATSAPP_GRAPH_VERSION || "v21.0";

export type WhatsAppConfig = {
  accessToken: string;
  phoneNumberId: string;
  verifyToken: string;
  appSecret: string | null;
};

export function getWhatsAppConfig(): WhatsAppConfig | null {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN;

  if (!accessToken || !phoneNumberId || !verifyToken) return null;

  return {
    accessToken,
    phoneNumberId,
    verifyToken,
    appSecret: process.env.WHATSAPP_APP_SECRET || null,
  };
}

/**
 * Verifies Meta's `X-Hub-Signature-256` header against the raw request body.
 *
 * Returns false when the app secret is configured but the signature does not
 * match. When no app secret is configured this returns true, so a deployment
 * can be brought up before the secret is issued — set WHATSAPP_APP_SECRET in
 * production so unsigned callers are rejected.
 */
export function verifyWhatsAppSignature({
  rawBody,
  signatureHeader,
  appSecret,
}: {
  rawBody: string;
  signatureHeader: string | null;
  appSecret: string | null;
}) {
  if (!appSecret) return true;
  if (!signatureHeader?.startsWith("sha256=")) return false;

  const expected = createHmac("sha256", appSecret).update(rawBody, "utf8").digest();
  const received = Buffer.from(signatureHeader.slice("sha256=".length), "hex");

  if (received.length !== expected.length) return false;

  return timingSafeEqual(expected, received);
}

type SendTextResult = { ok: boolean; error?: string };

export async function sendWhatsAppText({
  config,
  to,
  body,
}: {
  config: WhatsAppConfig;
  to: string;
  body: string;
}): Promise<SendTextResult> {
  const response = await fetch(
    `https://graph.facebook.com/${graphVersion}/${config.phoneNumberId}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "text",
        // WhatsApp caps a text body at 4096 characters.
        text: { preview_url: false, body: body.slice(0, 4000) },
      }),
    },
  );

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    return { ok: false, error: `WhatsApp send failed (${response.status}): ${detail.slice(0, 300)}` };
  }

  return { ok: true };
}

export type WhatsAppMedia = {
  body: ArrayBuffer;
  contentType: string;
  fileName: string;
};

/**
 * Resolves a media id to a short-lived download URL and fetches the bytes.
 */
export async function downloadWhatsAppMedia({
  config,
  mediaId,
}: {
  config: WhatsAppConfig;
  mediaId: string;
}): Promise<WhatsAppMedia | null> {
  const lookup = await fetch(`https://graph.facebook.com/${graphVersion}/${mediaId}`, {
    headers: { Authorization: `Bearer ${config.accessToken}` },
  });

  if (!lookup.ok) return null;

  const meta = (await lookup.json()) as {
    url?: string;
    mime_type?: string;
    file_name?: string;
  };

  if (!meta.url) return null;

  const download = await fetch(meta.url, {
    headers: { Authorization: `Bearer ${config.accessToken}` },
  });

  if (!download.ok) return null;

  const contentType = meta.mime_type || download.headers.get("content-type") || "application/octet-stream";

  return {
    body: await download.arrayBuffer(),
    contentType,
    fileName: meta.file_name || `whatsapp-${mediaId}.${extensionFor(contentType)}`,
  };
}

function extensionFor(contentType: string) {
  const [, subtype = "bin"] = contentType.split("/");
  const cleaned = subtype.split(";")[0];

  if (cleaned === "jpeg") return "jpg";
  if (cleaned === "quicktime") return "mov";
  if (cleaned === "mpeg") return "mp3";

  return cleaned;
}

// --- Inbound webhook payload shapes (only the fields this app reads) --------

export type WhatsAppInboundMessage = {
  id: string;
  from: string;
  type: string;
  timestamp?: string;
  text?: { body?: string };
  image?: { id?: string; caption?: string; mime_type?: string };
  video?: { id?: string; caption?: string; mime_type?: string };
  audio?: { id?: string; mime_type?: string };
  document?: { id?: string; caption?: string; filename?: string; mime_type?: string };
};

export type WhatsAppWebhookPayload = {
  object?: string;
  entry?: Array<{
    id?: string;
    changes?: Array<{
      field?: string;
      value?: {
        messaging_product?: string;
        metadata?: { phone_number_id?: string };
        contacts?: Array<{ profile?: { name?: string }; wa_id?: string }>;
        messages?: WhatsAppInboundMessage[];
      };
    }>;
  }>;
};

/** Flattens the nested webhook envelope into the messages it carries. */
export function extractInboundMessages(payload: WhatsAppWebhookPayload) {
  const results: Array<{ message: WhatsAppInboundMessage; contactName: string | null }> = [];

  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = change.value;
      if (!value?.messages?.length) continue;

      const contactName = value.contacts?.[0]?.profile?.name ?? null;

      for (const message of value.messages) {
        results.push({ message, contactName });
      }
    }
  }

  return results;
}

/** Returns the media id attached to a message, if it carries one. */
export function mediaIdOf(message: WhatsAppInboundMessage): string | null {
  return (
    message.image?.id ??
    message.video?.id ??
    message.audio?.id ??
    message.document?.id ??
    null
  );
}

export function captionOf(message: WhatsAppInboundMessage): string | null {
  return (
    message.text?.body ??
    message.image?.caption ??
    message.video?.caption ??
    message.document?.caption ??
    null
  );
}

export function normalizePhoneNumber(value: string) {
  return value.replace(/[^\d]/g, "");
}
