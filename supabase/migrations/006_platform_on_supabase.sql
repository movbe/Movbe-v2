-- Movbe: login, videos and social features move from Firebase to Supabase.
--
-- User ids are now auth.users ids, stored as text like every other user id here.
-- Browsers only talk to Supabase to sign in. All data goes through the Next.js API with the
-- service role, so tables have RLS on and no policies.

-- 1. Profiles ---------------------------------------------------------------------------

-- Firebase-era profiles keep their shares but release their email, so the same person can
-- sign up again
update public.profiles
  set email = null
  where id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

-- auth.users already guarantees unique emails; here a stale copy would only block sign-ups
alter table public.profiles drop constraint if exists profiles_email_key;

alter table public.profiles
  add column if not exists cover_image_url text,
  add column if not exists first_name text,
  add column if not exists last_name text,
  add column if not exists date_of_birth date,
  add column if not exists age_verified boolean not null default false,
  add column if not exists terms_accepted_at timestamptz,
  add column if not exists notification_settings jsonb not null default '{}'::jsonb;

-- 2. Videos -----------------------------------------------------------------------------

create table if not exists public.videos (
  id uuid primary key default gen_random_uuid(),
  uploader_id text not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  description text not null default '',
  category text not null,
  tags text[] not null default '{}',
  language text not null default 'es',
  visibility text not null default 'public' check (visibility in ('public', 'private', 'unlisted')),
  status text not null default 'published' check (status in ('published', 'processing', 'draft')),
  video_url text not null,
  thumbnail_url text not null default '',
  duration numeric(8, 2) not null default 0 check (duration >= 0),
  -- Maintained by the triggers below, never written by the app
  view_count integer not null default 0,
  like_count integer not null default 0,
  dislike_count integer not null default 0,
  comment_count integer not null default 0,
  rating numeric(4, 2) not null default 0,
  rating_count integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_videos_feed
  on public.videos(created_at desc) where visibility = 'public' and status = 'published';
create index if not exists idx_videos_uploader on public.videos(uploader_id, created_at desc);

create table if not exists public.video_comments (
  id uuid primary key default gen_random_uuid(),
  video_id uuid not null references public.videos(id) on delete cascade,
  user_id text not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists idx_video_comments_video
  on public.video_comments(video_id, created_at desc);
create index if not exists idx_video_comments_user on public.video_comments(user_id);

-- One like or dislike, and one rating, per person and video
create table if not exists public.video_reactions (
  video_id uuid not null references public.videos(id) on delete cascade,
  user_id text not null references public.profiles(id) on delete cascade,
  is_like boolean not null,
  created_at timestamptz not null default now(),
  primary key (video_id, user_id)
);
create index if not exists idx_video_reactions_user on public.video_reactions(user_id);

create table if not exists public.video_ratings (
  video_id uuid not null references public.videos(id) on delete cascade,
  user_id text not null references public.profiles(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  created_at timestamptz not null default now(),
  primary key (video_id, user_id)
);
create index if not exists idx_video_ratings_user on public.video_ratings(user_id);

create table if not exists public.video_views (
  id bigserial primary key,
  video_id uuid not null references public.videos(id) on delete cascade,
  viewer_id text references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_video_views_video on public.video_views(video_id, created_at);
create index if not exists idx_video_views_viewer on public.video_views(viewer_id);

-- Followers ("subscriptions" is the paid-plan table)
create table if not exists public.channel_followers (
  channel_id text not null references public.profiles(id) on delete cascade,
  follower_id text not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (channel_id, follower_id),
  check (channel_id <> follower_id)
);
create index if not exists idx_channel_followers_follower
  on public.channel_followers(follower_id);

-- 3. Counters ---------------------------------------------------------------------------
-- Recounted from the rows, so they can't drift or be set by hand

create or replace function public.refresh_video_reactions() returns trigger
language plpgsql set search_path = '' as $$
declare v_id uuid := coalesce(new.video_id, old.video_id);
begin
  update public.videos set
    like_count = (select count(*) from public.video_reactions r where r.video_id = v_id and r.is_like),
    dislike_count = (select count(*) from public.video_reactions r where r.video_id = v_id and not r.is_like)
  where id = v_id;
  return null;
end $$;

create or replace function public.refresh_video_rating() returns trigger
language plpgsql set search_path = '' as $$
declare v_id uuid := coalesce(new.video_id, old.video_id);
begin
  update public.videos v set rating = s.average, rating_count = s.total
  from (
    select coalesce(avg(r.rating), 0) as average, count(*) as total
    from public.video_ratings r where r.video_id = v_id
  ) s
  where v.id = v_id;
  return null;
end $$;

create or replace function public.refresh_video_comments() returns trigger
language plpgsql set search_path = '' as $$
declare v_id uuid := coalesce(new.video_id, old.video_id);
begin
  update public.videos set
    comment_count = (select count(*) from public.video_comments c where c.video_id = v_id)
  where id = v_id;
  return null;
end $$;

create or replace function public.count_video_view() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.videos set view_count = view_count + 1 where id = new.video_id;
  return null;
end $$;

drop trigger if exists video_reactions_count on public.video_reactions;
create trigger video_reactions_count after insert or update or delete on public.video_reactions
  for each row execute function public.refresh_video_reactions();

drop trigger if exists video_ratings_count on public.video_ratings;
create trigger video_ratings_count after insert or update or delete on public.video_ratings
  for each row execute function public.refresh_video_rating();

drop trigger if exists video_comments_count on public.video_comments;
create trigger video_comments_count after insert or delete on public.video_comments
  for each row execute function public.refresh_video_comments();

drop trigger if exists video_views_count on public.video_views;
create trigger video_views_count after insert on public.video_views
  for each row execute function public.count_video_view();

-- 4. Queries ----------------------------------------------------------------------------

-- Plain substring match: the text is never interpreted as a pattern
create or replace function public.search_videos(p_query text, p_limit integer)
returns setof public.videos
language sql stable set search_path = '' as $$
  select v.* from public.videos v
  where v.visibility = 'public' and v.status = 'published'
    and (
      strpos(lower(v.title), lower(p_query)) > 0
      or strpos(lower(v.description), lower(p_query)) > 0
      or exists (select 1 from unnest(v.tags) t where strpos(lower(t), lower(p_query)) > 0)
    )
  order by strpos(lower(v.title), lower(p_query)) > 0 desc, v.created_at desc
  limit p_limit;
$$;

-- Views per day of everything a creator uploaded
create or replace function public.channel_view_stats(p_uploader text, p_days integer)
returns table (day date, views bigint, viewers bigint)
language sql stable set search_path = '' as $$
  select d::date, count(w.id), count(distinct w.viewer_id)
  from generate_series(
    (now() at time zone 'utc')::date - (p_days - 1),
    (now() at time zone 'utc')::date,
    interval '1 day'
  ) d
  left join (
    select vw.id, vw.viewer_id, (vw.created_at at time zone 'utc')::date as viewed_on
    from public.video_views vw
    join public.videos v on v.id = vw.video_id
    where v.uploader_id = p_uploader
  ) w on w.viewed_on = d::date
  group by d order by d;
$$;

-- 5. Server-only access -----------------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array[
    'videos', 'video_comments', 'video_reactions', 'video_ratings', 'video_views',
    'channel_followers'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
grant usage, select on sequence public.video_views_id_seq to service_role;

revoke all on function public.search_videos(text, integer) from public, anon, authenticated;
revoke all on function public.channel_view_stats(text, integer) from public, anon, authenticated;
grant execute on function public.search_videos(text, integer) to service_role;
grant execute on function public.channel_view_stats(text, integer) to service_role;
