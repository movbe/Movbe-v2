-- Movbe: one row per subscription charge Mercado Pago attempted, for the payment history
-- on /billing and to tell a customer when a renewal failed.
--
-- Access is still decided by subscriptions.access_until (see 005): this table is a record,
-- never the source of a plan. Rows are keyed by Mercado Pago's authorized payment id, so a
-- retried charge (rejected, then approved) updates the same row.

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references public.profiles(id) on delete cascade,
  subscription_id uuid references public.subscriptions(id) on delete set null,
  provider text not null default 'mercadopago',
  provider_payment_id text not null unique,
  status text not null check (status in ('approved', 'pending', 'failed', 'refunded')),
  amount numeric(14, 2),
  currency text not null,
  -- The plan the charge was for, as it stood when it was recorded
  plan_tier text check (plan_tier in ('personal', 'pro', 'business')),
  seats integer check (seats >= 1 and seats <= 500),
  charged_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_payments_user on public.payments(user_id, charged_at desc);
create index if not exists idx_payments_subscription on public.payments(subscription_id);

alter table public.payments enable row level security;
