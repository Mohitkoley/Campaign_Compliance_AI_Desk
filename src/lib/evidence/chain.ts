/**
 * Audit log hash chain — pure functions.
 *
 * Split out of integrity.ts with no server-only import so the chain can be
 * exercised directly. This is the part where a subtle mistake would produce a
 * chain that looks verified but proves nothing, so it needs to be testable.
 */

import { createHash } from "node:crypto";

export const hashAlgorithm = "sha256";

// --- Audit log hash chain -------------------------------------------------

export type AuditChainEntry = {
  organization_id: string;
  actor_id: string | null;
  actor_name: string | null;
  actor_role: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  metadata: Record<string, unknown>;
};

/** The previous-hash value used for the first entry in an organization's chain. */
export const genesisHash = "0".repeat(64);

/**
 * Hashes one audit entry together with its predecessor.
 *
 * Field order is fixed and values are JSON-encoded so the same entry always
 * produces the same hash. Changing this function invalidates every chain
 * written before it, so treat it as a wire format.
 */
export function computeEntryHash({
  entry,
  previousHash,
  chainIndex,
  createdAt,
}: {
  entry: AuditChainEntry;
  previousHash: string;
  chainIndex: number;
  createdAt: string;
}) {
  const canonical = JSON.stringify([
    previousHash,
    chainIndex,
    createdAt,
    entry.organization_id,
    entry.actor_id ?? null,
    entry.actor_role ?? null,
    entry.action,
    entry.entity_type ?? null,
    entry.entity_id ?? null,
    entry.metadata ?? {},
  ]);

  return createHash(hashAlgorithm).update(canonical, "utf8").digest("hex");
}

export type ChainVerification = {
  checked: number;
  intact: boolean;
  /** Chain indexes where the recomputed hash did not match what was stored. */
  brokenAt: number[];
  /** Chain indexes that are missing from an otherwise contiguous run. */
  missing: number[];
};

type StoredAuditRow = AuditChainEntry & {
  created_at: string;
  chain_index: number | null;
  previous_hash: string | null;
  entry_hash: string | null;
};

/**
 * Recomputes an organization's chain and reports where it diverges.
 *
 * Both failure modes are reported separately because they mean different
 * things: a broken hash means an entry was altered, a missing index means one
 * was removed.
 */
export function verifyChain(rows: StoredAuditRow[]): ChainVerification {
  const chained = rows
    .filter((row) => row.chain_index !== null)
    .sort((a, b) => (a.chain_index as number) - (b.chain_index as number));

  const brokenAt: number[] = [];
  const missing: number[] = [];
  let expectedIndex = 0;
  let expectedPrevious = genesisHash;

  for (const row of chained) {
    const index = row.chain_index as number;

    if (index > expectedIndex) {
      for (let gap = expectedIndex; gap < index; gap += 1) missing.push(gap);

      // Linkage cannot be checked across a gap — the removed entry's hash is
      // exactly what is unavailable. Report the gap once and keep verifying
      // each remaining entry's own integrity rather than flagging every
      // subsequent row as broken too.
      expectedPrevious = row.previous_hash ?? genesisHash;
    }

    const recomputed = computeEntryHash({
      entry: row,
      previousHash: row.previous_hash ?? genesisHash,
      chainIndex: index,
      createdAt: row.created_at,
    });

    if (recomputed !== row.entry_hash || row.previous_hash !== expectedPrevious) {
      brokenAt.push(index);
    }

    expectedPrevious = row.entry_hash ?? genesisHash;
    expectedIndex = index + 1;
  }

  return {
    checked: chained.length,
    intact: brokenAt.length === 0 && missing.length === 0,
    brokenAt,
    missing,
  };
}

