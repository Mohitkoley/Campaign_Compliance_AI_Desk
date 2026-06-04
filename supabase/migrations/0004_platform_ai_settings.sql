create table if not exists public.platform_runtime_settings (
  id boolean primary key default true check (id),
  active_environment text not null default 'development'
    check (active_environment in ('development', 'production')),
  updated_at timestamptz not null default now()
);

create table if not exists public.platform_ai_settings (
  id uuid primary key default gen_random_uuid(),
  environment text not null
    check (environment in ('development', 'production')),
  provider text not null
    check (provider in ('openai', 'oaibest', 'airforce')),
  api_key text not null,
  api_key_hint text not null,
  base_url text,
  analysis_model text,
  embedding_model text,
  active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (environment, provider)
);

create unique index if not exists platform_ai_settings_one_active_per_env_idx
on public.platform_ai_settings (environment)
where active;

drop trigger if exists platform_runtime_settings_set_updated_at on public.platform_runtime_settings;

create trigger platform_runtime_settings_set_updated_at
before update on public.platform_runtime_settings
for each row execute function public.set_updated_at();

drop trigger if exists platform_ai_settings_set_updated_at on public.platform_ai_settings;

create trigger platform_ai_settings_set_updated_at
before update on public.platform_ai_settings
for each row execute function public.set_updated_at();

alter table public.platform_runtime_settings enable row level security;
alter table public.platform_ai_settings enable row level security;

create index if not exists platform_ai_settings_environment_provider_idx
on public.platform_ai_settings (environment, provider);

insert into public.platform_runtime_settings (id, active_environment)
values (true, 'development')
on conflict (id) do nothing;
