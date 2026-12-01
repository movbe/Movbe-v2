-- Movbe: switch share/voice-library identity from Supabase Auth to Firebase Auth.
--
-- The app's login is Firebase; Supabase is used only as the database. User ids are
-- therefore Firebase UIDs (text), not auth.users uuids. All reads/writes go through
-- Next.js API routes using the service-role key after verifying the Firebase ID token,
-- so anon-key RLS policies based on auth.uid() are removed (they could never match).

-- 1. Drop policies that depend on the columns being retyped / on auth.uid()
drop policy if exists "Profiles are viewable by everyone" on public.profiles;
drop policy if exists "Users can insert their own profile" on public.profiles;
drop policy if exists "Users can update their own profile" on public.profiles;
drop policy if exists "Users manage their own audio templates" on public.audio_templates;
drop policy if exists "Shares are publicly readable for OG unfurling and tap-to-reveal" on public.shares;
drop policy if exists "Authenticated users can create their own shares" on public.shares;
drop policy if exists "Sharers can update their own shares" on public.shares;
drop policy if exists "Anyone can record share events" on public.share_events;
drop policy if exists "Sharers can read events for their own shares" on public.share_events;

-- 2. Drop FKs on user ids (including profiles -> auth.users)
alter table public.profiles drop constraint if exists profiles_id_fkey;
alter table public.audio_templates drop constraint if exists audio_templates_user_id_fkey;
alter table public.shares drop constraint if exists shares_sharer_id_fkey;

-- 3. Retype user ids to text (Firebase UID)
drop function if exists public.get_share_chain(uuid);

alter table public.profiles alter column id type text using id::text;
alter table public.audio_templates alter column user_id type text using user_id::text;
alter table public.shares alter column sharer_id type text using sharer_id::text;

-- 4. Restore FKs against profiles(id)
alter table public.audio_templates
  add constraint audio_templates_user_id_fkey
  foreign key (user_id) references public.profiles(id) on delete cascade;

alter table public.shares
  add constraint shares_sharer_id_fkey
  foreign key (sharer_id) references public.profiles(id) on delete set null;

-- 5. RLS stays enabled with no anon policies: only the service role (server) can access.
alter table public.profiles enable row level security;
alter table public.audio_templates enable row level security;
alter table public.shares enable row level security;
alter table public.share_events enable row level security;

-- 6. Recreate the recursive attribution query (P6) with text sharer ids
create or replace function public.get_share_chain(target_share_id uuid)
returns table (
  id uuid,
  short_id text,
  sharer_id text,
  parent_share_id uuid,
  audio_url text,
  hop integer,
  created_at timestamptz
)
language sql
stable
as $$
  with recursive chain as (
    select s.id, s.short_id, s.sharer_id, s.parent_share_id, s.audio_url, 0 as hop, s.created_at
    from public.shares s
    where s.id = target_share_id
    union all
    select child.id, child.short_id, child.sharer_id, child.parent_share_id, child.audio_url, c.hop + 1, child.created_at
    from public.shares child
    join chain c on child.parent_share_id = c.id
  )
  select * from chain order by hop asc, created_at asc;
$$;
