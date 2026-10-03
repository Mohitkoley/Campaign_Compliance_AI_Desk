import "server-only";

import { createHash, randomBytes } from "node:crypto";

export type McpScope = "mcp:read" | "mcp:write";

export type McpApiToken = {
  id: string;
  organization_id: string;
  user_id: string;
  name: string;
  token_prefix: string;
  token_hash: string;
  scopes: McpScope[];
  expires_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
  created_at: string;
};

export function hashMcpToken(token: string) {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function newMcpToken() {
  const token = `ccai_mcp_${randomBytes(32).toString("base64url")}`;
  return {
    token,
    hash: hashMcpToken(token),
    prefix: token.slice(0, 20),
  };
}

export function hasMcpScope(scopes: readonly string[], scope: McpScope) {
  return scopes.includes(scope);
}
