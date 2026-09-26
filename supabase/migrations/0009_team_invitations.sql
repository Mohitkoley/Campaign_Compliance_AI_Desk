-- Workspaces, team invitations, and member management.
--
-- Until now every sign-up silently created its own organization, so five staff
-- from one campaign ended up in five unrelated workspaces. This migration:
--   1. Stops sign-up from creating a workspace. A new account lands on a
--      welcome screen where it accepts an invitation or creates a workspace.
--   2. Adds invitations, addressed to an email address and accepted through
--      a private link. Only the addressee's account can accept one.
--   3. Moves membership and role changes into checked functions, and closes a
--      hole where any user could update their own role through the API.
--
-- Safe to re-run: functions are replaced, policies drop before they are
-- created, and tables, columns and indexes are created conditionally.

-- ---------------------------------------------------------------------------
-- 1. Sign-up no longer creates a workspace
-- ---------------------------------------------------------------------------

-- The trigger stays attached so existing deployments need no trigger change;
-- it simply no longer does anything. Accounts that already have a workspace
-- are unaffected.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  return new;
end;
$$;

-- What kind of client a workspace is, so it is recognisable in the platform
-- admin view. Optional: nothing depends on these.
alter table public.organizations
  add column if not exists organization_type text
    check (organization_type in ('party', 'candidate', 'agency', 'other')),
  add column if not exists party_name text,
  add column if not exists created_by uuid references auth.users(id) on delete set null;

-- ---------------------------------------------------------------------------
-- 2. Invitations
-- ---------------------------------------------------------------------------

-- The token itself is never stored: only its SHA-256, so a database read does
-- not yield working invite links. The app shows the link once, when created.
create table if not exists public.invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  email text not null check (email = lower(email)),
  role text not null check (role in ('admin', 'manager', 'reviewer', 'viewer')),
  token_hash text not null unique,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'declined', 'revoked')),
  invited_by uuid references auth.users(id) on delete set null,
  invited_by_name text,
  expires_at timestamptz not null,
  accepted_by uuid references auth.users(id) on delete set null,
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One live invitation per person per workspace. Re-inviting replaces the link
-- on the existing row rather than creating a second one.
create unique index if not exists invitations_pending_email_idx
on public.invitations (organization_id, email)
where status = 'pending';

create index if not exists invitations_email_idx
on public.invitations (email, status);

drop trigger if exists invitations_set_updated_at on public.invitations;
create trigger invitations_set_updated_at
before update on public.invitations
for each row execute function public.set_updated_at();

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.current_role() = 'admin', false)
$$;

alter table public.invitations enable row level security;

drop policy if exists "admins can read invitations" on public.invitations;
create policy "admins can read invitations"
on public.invitations for select
to authenticated
using (organization_id = private.current_organization_id() and private.is_admin());

drop policy if exists "admins can create invitations" on public.invitations;
create policy "admins can create invitations"
on public.invitations for insert
to authenticated
with check (
  organization_id = private.current_organization_id()
  and private.is_admin()
  and status = 'pending'
);

-- Revoking and re-issuing. Accepting and declining go through the functions
-- below, which run as the invitee rather than as an admin.
drop policy if exists "admins can update invitations" on public.invitations;
create policy "admins can update invitations"
on public.invitations for update
to authenticated
using (organization_id = private.current_organization_id() and private.is_admin())
with check (
  organization_id = private.current_organization_id()
  and private.is_admin()
  and status in ('pending', 'revoked')
);

-- ---------------------------------------------------------------------------
-- 3. Profiles: names are self-service, roles and membership are not
-- ---------------------------------------------------------------------------

-- The existing "users can update own profile" policy let a viewer set their
-- own role to admin. Row policies cannot restrict columns, so column
-- privileges do: through the API a user may change only a display name.
revoke update on public.profiles from anon, authenticated;
grant update (full_name) on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------

create or replace function private.current_email()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select lower(email) from auth.users where id = auth.uid()
$$;

create or replace function private.token_hash(p_token text)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(extensions.digest(p_token, 'sha256'), 'hex')
$$;

-- Creates a workspace for a signed-in account that has none, with the caller
-- as its admin.
create or replace function public.create_workspace(
  p_name text,
  p_type text default null,
  p_party_name text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_name text := btrim(coalesce(p_name, ''));
  v_org uuid;
  v_full_name text;
begin
  if v_user is null then
    raise exception 'Sign in first.' using errcode = '28000';
  end if;

  if exists (select 1 from public.profiles where id = v_user) then
    raise exception 'This account already belongs to a workspace.' using errcode = 'P0001';
  end if;

  if char_length(v_name) < 2 or char_length(v_name) > 120 then
    raise exception 'Workspace name must be between 2 and 120 characters.' using errcode = '22023';
  end if;

  if p_type is not null and p_type not in ('party', 'candidate', 'agency', 'other') then
    raise exception 'Unknown workspace type.' using errcode = '22023';
  end if;

  select nullif(btrim(raw_user_meta_data ->> 'full_name'), '')
  into v_full_name
  from auth.users
  where id = v_user;

  insert into public.organizations (name, organization_type, party_name, created_by)
  values (v_name, p_type, nullif(btrim(coalesce(p_party_name, '')), ''), v_user)
  returning id into v_org;

  insert into public.profiles (id, organization_id, full_name, role)
  values (v_user, v_org, v_full_name, 'admin');

  return v_org;
end;
$$;

-- Invitations addressed to the caller's email that can still be accepted.
create or replace function public.my_pending_invitations()
returns table (
  id uuid,
  organization_name text,
  role text,
  invited_by_name text,
  expires_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select i.id, o.name, i.role, i.invited_by_name, i.expires_at
  from public.invitations i
  join public.organizations o on o.id = i.organization_id
  where i.email = private.current_email()
    and i.status = 'pending'
    and i.expires_at > now()
  order by i.created_at desc
$$;

-- What an invite link is for, shown before anyone signs in. Knowing the
-- token is the authorisation to see this; it reveals nothing else.
create or replace function public.invitation_preview(p_token text)
returns table (
  organization_name text,
  role text,
  email text,
  invited_by_name text,
  status text,
  expires_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    o.name,
    i.role,
    i.email,
    i.invited_by_name,
    case when i.status = 'pending' and i.expires_at <= now() then 'expired' else i.status end,
    i.expires_at
  from public.invitations i
  join public.organizations o on o.id = i.organization_id
  where i.token_hash = private.token_hash(p_token)
$$;

-- Accepts an invitation, by id (from the welcome screen) or by token (from an
-- invite link). Either way it must be addressed to the caller's own email,
-- and the caller must not already belong to a workspace.
create or replace function public.accept_invitation(
  p_invitation_id uuid default null,
  p_token text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_email text := private.current_email();
  v_invite public.invitations%rowtype;
  v_full_name text;
begin
  if v_user is null then
    raise exception 'Sign in first.' using errcode = '28000';
  end if;

  select * into v_invite
  from public.invitations
  where (p_invitation_id is not null and id = p_invitation_id)
     or (p_token is not null and token_hash = private.token_hash(p_token))
  for update;

  if not found then
    raise exception 'This invitation does not exist.' using errcode = 'P0002';
  end if;

  if v_invite.email <> v_email then
    raise exception 'This invitation was sent to a different email address.' using errcode = '42501';
  end if;

  if v_invite.status <> 'pending' then
    raise exception 'This invitation has already been %.', v_invite.status using errcode = 'P0001';
  end if;

  if v_invite.expires_at <= now() then
    raise exception 'This invitation has expired. Ask for a new one.' using errcode = 'P0001';
  end if;

  if exists (select 1 from public.profiles where id = v_user) then
    raise exception 'This account already belongs to a workspace.' using errcode = 'P0001';
  end if;

  select nullif(btrim(raw_user_meta_data ->> 'full_name'), '')
  into v_full_name
  from auth.users
  where id = v_user;

  insert into public.profiles (id, organization_id, full_name, role)
  values (v_user, v_invite.organization_id, v_full_name, v_invite.role);

  update public.invitations
  set status = 'accepted', accepted_by = v_user, accepted_at = now()
  where id = v_invite.id;

  return v_invite.organization_id;
end;
$$;

create or replace function public.decline_invitation(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.invitations
  set status = 'declined'
  where id = p_invitation_id
    and email = private.current_email()
    and status = 'pending';

  if not found then
    raise exception 'This invitation cannot be declined.' using errcode = 'P0002';
  end if;
end;
$$;

-- Members of the caller's workspace, with their sign-in email, which profiles
-- do not hold and auth.users does not expose.
create or replace function public.team_members()
returns table (
  id uuid,
  full_name text,
  email text,
  role text,
  joined_at timestamptz,
  last_sign_in_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.full_name, u.email::text, p.role, p.created_at, u.last_sign_in_at
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.organization_id = private.current_organization_id()
  order by p.created_at
$$;

create or replace function public.change_member_role(p_user_id uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := private.current_organization_id();
  v_current text;
begin
  if not private.is_admin() then
    raise exception 'Only a workspace admin can change roles.' using errcode = '42501';
  end if;

  if p_role not in ('admin', 'manager', 'reviewer', 'viewer') then
    raise exception 'Unknown role.' using errcode = '22023';
  end if;

  select role into v_current
  from public.profiles
  where id = p_user_id and organization_id = v_org
  for update;

  if not found then
    raise exception 'That person is not in this workspace.' using errcode = 'P0002';
  end if;

  if v_current = 'admin' and p_role <> 'admin' and (
    select count(*) from public.profiles where organization_id = v_org and role = 'admin'
  ) <= 1 then
    raise exception 'A workspace needs at least one admin. Make someone else an admin first.' using errcode = 'P0001';
  end if;

  update public.profiles set role = p_role where id = p_user_id;
end;
$$;

-- Removes a member, or lets a member leave when p_user_id is their own id.
-- The account itself is kept: it returns to the welcome screen.
create or replace function public.remove_member(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := private.current_organization_id();
  v_role text;
begin
  if p_user_id <> auth.uid() and not private.is_admin() then
    raise exception 'Only a workspace admin can remove people.' using errcode = '42501';
  end if;

  select role into v_role
  from public.profiles
  where id = p_user_id and organization_id = v_org
  for update;

  if not found then
    raise exception 'That person is not in this workspace.' using errcode = 'P0002';
  end if;

  if v_role = 'admin' and (
    select count(*) from public.profiles where organization_id = v_org and role = 'admin'
  ) <= 1 and (
    select count(*) from public.profiles where organization_id = v_org
  ) > 1 then
    raise exception 'A workspace needs at least one admin. Make someone else an admin first.' using errcode = 'P0001';
  end if;

  delete from public.profiles where id = p_user_id;
end;
$$;

revoke all on function public.create_workspace(text, text, text) from public, anon;
revoke all on function public.my_pending_invitations() from public, anon;
revoke all on function public.accept_invitation(uuid, text) from public, anon;
revoke all on function public.decline_invitation(uuid) from public, anon;
revoke all on function public.team_members() from public, anon;
revoke all on function public.change_member_role(uuid, text) from public, anon;
revoke all on function public.remove_member(uuid) from public, anon;
revoke all on function public.invitation_preview(text) from public;

grant execute on function public.create_workspace(text, text, text) to authenticated;
grant execute on function public.my_pending_invitations() to authenticated;
grant execute on function public.accept_invitation(uuid, text) to authenticated;
grant execute on function public.decline_invitation(uuid) to authenticated;
grant execute on function public.team_members() to authenticated;
grant execute on function public.change_member_role(uuid, text) to authenticated;
grant execute on function public.remove_member(uuid) to authenticated;
grant execute on function public.invitation_preview(text) to anon, authenticated;
