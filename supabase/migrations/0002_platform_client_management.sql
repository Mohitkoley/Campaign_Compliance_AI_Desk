create table if not exists public.client_accounts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade unique,
  client_name text not null,
  primary_contact_name text,
  primary_contact_email text,
  primary_contact_phone text,
  lifecycle_status text not null default 'lead'
    check (lifecycle_status in ('lead', 'onboarding', 'active', 'at_risk', 'paused', 'cancelled')),
  onboarding_status text not null default 'not_started'
    check (onboarding_status in ('not_started', 'in_progress', 'completed', 'blocked')),
  internal_notes text,
  owner_name text,
  priority text not null default 'normal'
    check (priority in ('low', 'normal', 'high', 'urgent')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.subscription_packages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  monthly_price numeric(12, 2) not null default 0,
  yearly_price numeric(12, 2) not null default 0,
  currency text not null default 'INR',
  max_users integer,
  max_creatives integer,
  storage_limit_mb integer,
  feature_flags jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.client_subscriptions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  package_id uuid references public.subscription_packages(id) on delete set null,
  status text not null default 'trialing'
    check (status in ('trialing', 'active', 'past_due', 'paused', 'cancelled', 'expired')),
  billing_cycle text not null default 'monthly'
    check (billing_cycle in ('monthly', 'yearly', 'custom')),
  start_date date not null default current_date,
  renewal_date date,
  due_date date,
  seat_count integer not null default 1,
  amount numeric(12, 2) not null default 0,
  discount numeric(12, 2) not null default 0,
  payment_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.client_payments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  subscription_id uuid references public.client_subscriptions(id) on delete set null,
  amount numeric(12, 2) not null default 0,
  currency text not null default 'INR',
  due_date date,
  paid_date date,
  method text,
  reference_number text,
  status text not null default 'unpaid'
    check (status in ('unpaid', 'partial', 'paid', 'overdue', 'waived')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.client_interactions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  interaction_type text not null default 'note'
    check (interaction_type in ('call', 'email', 'meeting', 'support_note', 'renewal_follow_up', 'escalation', 'note')),
  subject text not null,
  notes text,
  follow_up_date date,
  created_by_email text,
  created_at timestamptz not null default now()
);

create table if not exists public.platform_admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_email text not null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  organization_id uuid references public.organizations(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create trigger client_accounts_set_updated_at
before update on public.client_accounts
for each row execute function public.set_updated_at();

create trigger subscription_packages_set_updated_at
before update on public.subscription_packages
for each row execute function public.set_updated_at();

create trigger client_subscriptions_set_updated_at
before update on public.client_subscriptions
for each row execute function public.set_updated_at();

create trigger client_payments_set_updated_at
before update on public.client_payments
for each row execute function public.set_updated_at();

alter table public.client_accounts enable row level security;
alter table public.subscription_packages enable row level security;
alter table public.client_subscriptions enable row level security;
alter table public.client_payments enable row level security;
alter table public.client_interactions enable row level security;
alter table public.platform_admin_audit_logs enable row level security;

create index if not exists client_accounts_status_idx
on public.client_accounts (lifecycle_status, priority);

create index if not exists client_subscriptions_org_status_idx
on public.client_subscriptions (organization_id, status, renewal_date);

create index if not exists client_payments_org_status_idx
on public.client_payments (organization_id, status, due_date);

create index if not exists client_interactions_org_created_idx
on public.client_interactions (organization_id, created_at desc);

create index if not exists platform_admin_audit_logs_created_idx
on public.platform_admin_audit_logs (created_at desc);

insert into public.subscription_packages (
  name,
  description,
  monthly_price,
  yearly_price,
  currency,
  max_users,
  max_creatives,
  storage_limit_mb,
  feature_flags
)
values
  (
    'Starter',
    'For small campaign teams running basic compliance review.',
    9999,
    99900,
    'INR',
    5,
    250,
    2048,
    '{\"creative_checker\": true, \"mcmc_helper\": true, \"evidence_desk\": false}'::jsonb
  ),
  (
    'Campaign Pro',
    'For active campaign teams needing evidence workflows and review history.',
    24999,
    249900,
    'INR',
    25,
    2000,
    10240,
    '{\"creative_checker\": true, \"mcmc_helper\": true, \"evidence_desk\": true, \"vault\": true}'::jsonb
  ),
  (
    'Enterprise',
    'For parties and agencies managing multiple review teams.',
    74999,
    749900,
    'INR',
    null,
    null,
    51200,
    '{\"creative_checker\": true, \"mcmc_helper\": true, \"evidence_desk\": true, \"vault\": true, \"priority_support\": true}'::jsonb
  )
on conflict do nothing;
