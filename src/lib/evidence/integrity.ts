import "server-only";

import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Evidence integrity.
 *
 * The vault already kept records. This makes those records checkable: every
 * preserved file carries a content hash, and every audit entry is chained to
 * the one before it, so a removed or altered entry is detectable rather than
 * merely disallowed by policy.
 *
 * Scope note, because the distinction matters in a legal conversation: the
 * certificate signature here is an HMAC using a server-held key. It proves
 * this system issued the certificate and that nobody has edited it since. It
 * is NOT a digital signature under the IT Act — that requires a DSC issued by
 * a licensed Certifying Authority, which is a procurement step, not code.
 */

import {
  computeEntryHash,
  genesisHash,
  hashAlgorithm,
  verifyChain,
  type AuditChainEntry,
  type ChainVerification,
} from "@/lib/evidence/chain";

export { computeEntryHash, genesisHash, hashAlgorithm, verifyChain };
export type { AuditChainEntry, ChainVerification };

export const signatureAlgorithm = "hmac-sha256";

export function hashContent(buffer: ArrayBuffer | Buffer) {
  return createHash(hashAlgorithm)
    .update(Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer))
    .digest("hex");
}

type ChainTip = { chain_index: number | null; entry_hash: string | null };

/**
 * Appends an audit entry, chained to the organization's latest entry.
 *
 * Chaining starts from now rather than backfilling: hashing rows nobody has
 * verified would produce a chain that proves nothing about the past while
 * looking as if it did.
 *
 * Returns the written row's chain index, or null when the entry could not be
 * chained. Audit writes must never break the operation they describe, so
 * failures here fall back to an unchained insert.
 */
export async function appendAuditEntry({
  supabase,
  entry,
}: {
  supabase: SupabaseClient;
  entry: AuditChainEntry;
}): Promise<number | null> {
  const createdAt = new Date().toISOString();

  try {
    const { data: tip } = await supabase
      .from("audit_logs")
      .select("chain_index, entry_hash")
      .eq("organization_id", entry.organization_id)
      .not("chain_index", "is", null)
      .order("chain_index", { ascending: false })
      .limit(1)
      .maybeSingle<ChainTip>();

    const chainIndex = (tip?.chain_index ?? -1) + 1;
    const previousHash = tip?.entry_hash ?? genesisHash;
    const entryHash = computeEntryHash({ entry, previousHash, chainIndex, createdAt });

    const { error } = await supabase.from("audit_logs").insert({
      ...entry,
      created_at: createdAt,
      chain_index: chainIndex,
      previous_hash: previousHash,
      entry_hash: entryHash,
    });

    if (error) throw new Error(error.message);

    return chainIndex;
  } catch {
    // Unchained rather than absent: a gap in the chain is recoverable, a
    // missing audit record is not.
    await supabase.from("audit_logs").insert(entry);
    return null;
  }
}

// --- Certificate signing --------------------------------------------------

function signingKey() {
  return process.env.EVIDENCE_SIGNING_KEY || null;
}

/**
 * Signs a certificate payload.
 *
 * Returns null when no key is configured, and callers store the certificate
 * unsigned rather than failing: an unsigned certificate still carries the
 * content hash and timestamps, which is most of its value.
 */
export function signPayload(payload: unknown): string | null {
  const key = signingKey();
  if (!key) return null;

  return createHmac(hashAlgorithm, key)
    .update(JSON.stringify(payload), "utf8")
    .digest("hex");
}

export function verifyPayloadSignature(payload: unknown, signature: string | null) {
  if (!signature) return false;

  const expected = signPayload(payload);
  if (!expected) return false;

  const expectedBytes = Buffer.from(expected, "hex");
  const providedBytes = Buffer.from(signature, "hex");

  if (expectedBytes.length !== providedBytes.length) return false;

  return timingSafeEqual(expectedBytes, providedBytes);
}

export function generateCertificateCode() {
  const now = new Date();
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("");

  return `EVC-${stamp}-${crypto.randomUUID().split("-")[0].toUpperCase()}`;
}
