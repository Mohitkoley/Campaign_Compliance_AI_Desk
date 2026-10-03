-- Persistent, per-user Copilot conversations. Conversations are private to the
-- member who created them, while still scoped to an organization for retention
-- and cleanup. Assistant payloads include dynamic UI instructions only.

create table if not exists public.copilot_conversations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'New conversation' check (char_length(title) between 1 and 160),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.copilot_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.copilot_conversations(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) between 1 and 5000),
  response jsonb,
  created_at timestamptz not null default now()
);

create index if not exists copilot_conversations_user_updated_idx
  on public.copilot_conversations (user_id, updated_at desc);

create index if not exists copilot_messages_conversation_created_idx
  on public.copilot_messages (conversation_id, created_at asc);

drop trigger if exists copilot_conversations_set_updated_at on public.copilot_conversations;
create trigger copilot_conversations_set_updated_at
before update on public.copilot_conversations
for each row execute function public.set_updated_at();

alter table public.copilot_conversations enable row level security;
alter table public.copilot_messages enable row level security;

revoke all on public.copilot_conversations, public.copilot_messages from anon;
grant select, insert, update, delete on public.copilot_conversations, public.copilot_messages to authenticated;

drop policy if exists "users manage their own copilot conversations"
on public.copilot_conversations;
create policy "users manage their own copilot conversations"
on public.copilot_conversations for all
to authenticated
using (
  organization_id = private.current_organization_id()
  and user_id = (select auth.uid())
)
with check (
  organization_id = private.current_organization_id()
  and user_id = (select auth.uid())
);

drop policy if exists "users manage messages in their own copilot conversations"
on public.copilot_messages;
create policy "users manage messages in their own copilot conversations"
on public.copilot_messages for all
to authenticated
using (
  organization_id = private.current_organization_id()
  and user_id = (select auth.uid())
  and exists (
    select 1
    from public.copilot_conversations conversation
    where conversation.id = conversation_id
      and conversation.organization_id = private.current_organization_id()
      and conversation.user_id = (select auth.uid())
  )
)
with check (
  organization_id = private.current_organization_id()
  and user_id = (select auth.uid())
  and exists (
    select 1
    from public.copilot_conversations conversation
    where conversation.id = conversation_id
      and conversation.organization_id = private.current_organization_id()
      and conversation.user_id = (select auth.uid())
  )
);
