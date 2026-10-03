-- Remote MCP credentials are intentionally server-managed. The browser never
-- reads a token hash, and the plaintext token is returned once at creation.
create table public.mcp_api_tokens (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  token_prefix text not null check (char_length(token_prefix) between 8 and 40),
  token_hash text not null unique check (char_length(token_hash) = 64),
  scopes text[] not null default array['mcp:read']::text[]
    check (scopes <@ array['mcp:read', 'mcp:write']::text[] and cardinality(scopes) > 0),
  expires_at timestamptz not null,
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index mcp_api_tokens_lookup_idx
  on public.mcp_api_tokens (token_hash)
  where revoked_at is null;

create index mcp_api_tokens_organization_idx
  on public.mcp_api_tokens (organization_id, created_at desc);

alter table public.mcp_api_tokens enable row level security;

-- Tokens are accessed only by authenticated server code using the service
-- role. Keeping this table inaccessible through the Data API prevents a
-- signed-in browser from enumerating token metadata or hashes.
revoke all on public.mcp_api_tokens from anon, authenticated;
