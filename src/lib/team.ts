import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { headers } from "next/headers";

import { appBaseUrl } from "@/lib/creatives/risk-card";
import { sendEmail } from "@/lib/notifications/dispatch";
import type { UserRole } from "@/lib/types";

/**
 * Team membership and invitations.
 *
 * A workspace is one client: a party unit, a candidate's campaign, or an
 * agency. People join one by invitation, addressed to their email address.
 * The invite link carries a random token; the database keeps only its hash,
 * so the link is shown once, when the invitation is created or re-sent.
 */

export const invitationLifetimeDays = 7;

export const roleOptions: { value: UserRole; label: string; description: string }[] = [
  {
    value: "admin",
    label: "Admin",
    description: "Everything, plus inviting people, changing roles, and workspace settings.",
  },
  {
    value: "manager",
    label: "Manager",
    description: "Submits and reviews creatives, runs evidence checks, and prepares packets.",
  },
  {
    value: "reviewer",
    label: "Reviewer",
    description: "Reviews and decides on creatives, and works on evidence.",
  },
  {
    value: "viewer",
    label: "Viewer",
    description: "Read-only access to creatives, reports, and evidence.",
  },
];

export function roleLabel(role: string) {
  return roleOptions.find((option) => option.value === role)?.label ?? role;
}

export function isRole(value: string): value is UserRole {
  return roleOptions.some((option) => option.value === value);
}

export function newInvitationToken() {
  const token = randomBytes(32).toString("base64url");
  // Must match private.token_hash in the database: hex SHA-256 of the token.
  const hash = createHash("sha256").update(token).digest("hex");
  return { token, hash };
}

export function invitationExpiry() {
  return new Date(Date.now() + invitationLifetimeDays * 24 * 60 * 60 * 1000).toISOString();
}

/** The app's public origin, falling back to the request's own. */
async function origin() {
  const configured = appBaseUrl();
  if (configured) return configured;

  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  const protocol =
    requestHeaders.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  return host ? `${protocol}://${host}` : "";
}

export async function invitationLink(token: string) {
  return `${await origin()}/invite/${token}`;
}

/**
 * Emails an invitation. Returns false when email is not configured or the
 * send failed; the admin always gets the link to share by hand as well.
 */
export async function sendInvitationEmail({
  email,
  link,
  organizationName,
  inviterName,
  role,
  expiresAt,
}: {
  email: string;
  link: string;
  organizationName: string;
  inviterName: string | null;
  role: string;
  expiresAt: string;
}) {
  const expires = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(
    new Date(expiresAt),
  );

  const result = await sendEmail({
    destination: email,
    subject: `You're invited to join ${organizationName} on Campaign Compliance AI Desk`,
    body: [
      `${inviterName ?? "A workspace admin"} has invited you to join ${organizationName} on Campaign Compliance AI Desk as ${roleLabel(role).toLowerCase()}.`,
      "",
      `Accept the invitation: ${link}`,
      "",
      `Sign in or create an account with this email address (${email}) to accept. The link expires on ${expires}.`,
      "",
      "If you were not expecting this invitation, you can ignore this email.",
    ].join("\n"),
  }).catch(() => ({ ok: false }));

  return result.ok;
}

/**
 * Only same-site relative paths are followed after sign-in, so a crafted
 * `next` parameter cannot send someone to another site.
 */
export function safeNextPath(value: string | null | undefined) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return null;
  }
  return value;
}
