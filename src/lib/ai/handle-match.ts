/**
 * Look-alike handle matching for the impersonation check.
 *
 * Kept free of server-only imports so it can be exercised directly: the
 * near-match rule is the part most likely to be wrong, and a wrong match
 * accuses someone.
 */

export type OfficialHandle = {
  id: string;
  owner_name: string;
  owner_type: string;
  platform: string;
  handle: string;
  profile_url: string | null;
  verified: boolean;
};

export type HandleMatch = {
  handle: OfficialHandle;
  kind: "exact" | "near";
  note: string;
};

/** Handles shorter than this are too generic to match safely. */
const minimumHandleLength = 4;

function normalizeHandle(value: string) {
  return value.trim().toLowerCase().replace(/^@+/, "").replace(/\s+/g, "");
}

/**
 * Splits text into the tokens that could be a handle.
 *
 * Matching whole tokens rather than substrings matters: `@acandidatee`
 * contains `acandidate`, but it is a look-alike account, not the real one.
 * Treating it as an exact match would tell a team their own account posted
 * something it did not.
 */
function candidateTokens(text: string) {
  return text
    .toLowerCase()
    .split(/[^a-z0-9._]+/)
    .map((token) => token.replace(/^[._]+|[._]+$/g, ""))
    .filter((token) => token.length >= minimumHandleLength - 1);
}

/**
 * Compares the identity a piece of media presents itself as with the
 * organization's registered official handles.
 *
 * An exact match means the media claims to come from an account the team
 * actually owns; if they did not publish it, something is posing as them. A
 * near match is the look-alike pattern: one character inserted, dropped, or
 * substituted.
 */
export function matchOfficialHandle({
  claimedIdentity,
  visibleText,
  handles,
}: {
  claimedIdentity: string | null;
  visibleText: string;
  handles: OfficialHandle[];
}): HandleMatch | null {
  const tokens = candidateTokens(`${claimedIdentity ?? ""} ${visibleText}`);

  if (tokens.length === 0) return null;

  let nearMatch: HandleMatch | null = null;

  for (const handle of handles) {
    const normalized = normalizeHandle(handle.handle);
    if (normalized.length < minimumHandleLength) continue;

    for (const token of tokens) {
      if (token === normalized) {
        // An exact match is conclusive enough to return immediately.
        return {
          handle,
          kind: "exact",
          note: `The media presents itself as ${handle.handle} on ${handle.platform}, a handle registered to ${handle.owner_name}. If your team did not publish this, the posting account is using your identity.`,
        };
      }

      if (!nearMatch && withinOneEdit(token, normalized)) {
        nearMatch = {
          handle,
          kind: "near",
          note: `The identity shown (${token}) closely resembles the registered handle ${handle.handle} on ${handle.platform} without matching it exactly. Look-alike handles are a common impersonation pattern.`,
        };
      }
    }
  }

  // Exact matches are preferred, so a near match is only returned once every
  // handle has been checked.
  return nearMatch;
}

/** True when two strings differ by at most one insertion, deletion, or substitution. */
export function withinOneEdit(a: string, b: string) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;

  const [shorter, longer] = a.length <= b.length ? [a, b] : [b, a];
  let shortIndex = 0;
  let longIndex = 0;
  let edits = 0;

  while (shortIndex < shorter.length && longIndex < longer.length) {
    if (shorter[shortIndex] === longer[longIndex]) {
      shortIndex += 1;
      longIndex += 1;
      continue;
    }

    edits += 1;
    if (edits > 1) return false;

    // Same length means a substitution; otherwise skip a character of the
    // longer string to test an insertion.
    if (shorter.length === longer.length) shortIndex += 1;
    longIndex += 1;
  }

  return edits + (longer.length - longIndex) + (shorter.length - shortIndex) <= 1;
}
