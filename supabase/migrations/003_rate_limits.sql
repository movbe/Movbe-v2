-- Movbe: durable fixed-window rate limiting for API routes.
-- In-memory counters don't work on serverless (each instance has its own memory),
-- so counts live in Postgres and are incremented atomically via RPC.

create table if not exists public.rate_limits (
  key text not null,
  window_start timestamptz not null,
  count integer not null default 0,
  primary key (key, window_start)
);

create index if not exists idx_rate_limits_window on public.rate_limits(window_start);

-- No anon policies: only the service role (server) may use it.
alter table public.rate_limits enable row level security;

-- Increments the counter for (key, current window) and returns the new count.
create or replace function public.hit_rate_limit(p_key text, p_window_seconds integer)
returns integer
language plpgsql
as $$
declare
  v_window timestamptz :=
    to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_count integer;
begin
  insert into public.rate_limits as rl (key, window_start, count)
  values (p_key, v_window, 1)
  on conflict (key, window_start) do update set count = rl.count + 1
  returning rl.count into v_count;

  -- Opportunistic cleanup of old windows (~1% of calls)
  if random() < 0.01 then
    delete from public.rate_limits where window_start < now() - interval '1 day';
  end if;

  return v_count;
end;
$$;

revoke all on function public.hit_rate_limit(text, integer) from public, anon, authenticated;
grant execute on function public.hit_rate_limit(text, integer) to service_role;
