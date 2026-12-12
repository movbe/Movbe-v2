-- Movbe: paid plans via Mercado Pago subscriptions (preapproval) and Business team seats.
--
-- A user's effective plan is the highest of:
--   * profiles.plan_tier (manual override, e.g. Enterprise deals),
--   * their own paid subscription,
--   * the Business subscription of the team they belong to.
-- All access goes through the service role (server), like the other Movbe tables.

-- 1. Teams (Business plan). One team per owner; seats include the owner.
create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null unique references public.profiles(id) on delete cascade,
  name text not null default '',
  seats integer not null default 1 check (seats >= 1 and seats <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- A user belongs to at most one team.
create table if not exists public.team_members (
  team_id uuid not null references public.teams(id) on delete cascade,
  user_id text not null unique references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  created_at timestamptz not null default now(),
  primary key (team_id, user_id)
);

create table if not exists public.team_invites (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  token text not null unique,
  label text not null default '',
  created_by text not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '14 days'),
  used_by text references public.profiles(id) on delete set null,
  used_at timestamptz
);

create index if not exists idx_team_invites_team on public.team_invites(team_id);

-- 2. Subscriptions (one row per checkout attempt; Mercado Pago preapproval id once created)
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references public.profiles(id) on delete cascade,
  provider text not null default 'mercadopago',
  provider_subscription_id text unique,
  plan_tier text not null check (plan_tier in ('personal', 'pro', 'business')),
  seats integer not null default 1 check (seats >= 1 and seats <= 500),
  status text not null default 'pending'
    check (status in ('pending', 'authorized', 'paused', 'cancelled')),
  amount numeric(14, 2) not null,
  currency text not null,
  team_id uuid references public.teams(id) on delete set null,
  next_payment_at timestamptz,
  -- End of the last period that was really paid; null until the first payment is confirmed
  access_until timestamptz,
  last_payment_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Downgrade chosen by the user; applies with the next confirmed payment
alter table public.subscriptions
  add column if not exists next_plan_tier text
    check (next_plan_tier in ('personal', 'pro', 'business')),
  add column if not exists next_seats integer check (next_seats >= 1 and next_seats <= 500);

create index if not exists idx_subscriptions_user on public.subscriptions(user_id, status);
create index if not exists idx_subscriptions_team on public.subscriptions(team_id);

alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.team_invites enable row level security;
alter table public.subscriptions enable row level security;
