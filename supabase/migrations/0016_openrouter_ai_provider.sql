alter table public.platform_ai_settings
  drop constraint if exists platform_ai_settings_provider_check;

alter table public.platform_ai_settings
  add constraint platform_ai_settings_provider_check
  check (provider in ('openai', 'oaibest', 'airforce', 'xkiro', 'openrouter'));
