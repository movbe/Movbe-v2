-- Movbe: P9 expiring previews (time / view limits) and P3 per-recipient preview variants.

-- P9: `expires_at` already exists (migration 001); add an optional view limit.
alter table public.shares
  add column if not exists max_views integer
  check (max_views is null or max_views > 0);

-- P3: per-recipient variants of a share. Each variant has its own sharer voice note and
-- composed assets, and is reached via /p/{short_id}?r={token}.
create table if not exists public.share_variants (
  id uuid primary key default gen_random_uuid(),
  share_id uuid not null references public.shares(id) on delete cascade,
  token text not null unique,
  recipient_label text not null default '',
  audio_url text,
  audio_duration_sec numeric(5,2),
  transcript text,
  assets jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_share_variants_share_id on public.share_variants(share_id);

-- Server-only access (service role), like the other Movbe tables.
alter table public.share_variants enable row level security;

-- Per-recipient analytics and view-limit counting
create index if not exists idx_share_events_share_type_recipient
  on public.share_events(share_id, event_type, recipient_token);
