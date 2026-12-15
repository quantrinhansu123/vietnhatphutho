-- Google OAuth tokens are server-side credentials. Never expose this table to client roles.
create table if not exists public.google_account (
  id uuid primary key default gen_random_uuid(),
  provider text not null default 'google',
  email text not null,
  refresh_token text not null,
  scope text,
  token_type text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint google_account_provider_email_key unique (provider, email)
);

alter table public.google_account enable row level security;
revoke all on table public.google_account from public, anon, authenticated;
grant select, insert, update, delete on table public.google_account to service_role;

comment on table public.google_account is
  'Server-only OAuth account credentials. Refresh tokens must never be exposed to browser clients.';
comment on column public.google_account.refresh_token is
  'Secret refresh token; access only from trusted backend using service_role.';
