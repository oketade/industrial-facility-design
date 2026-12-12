-- ---------------------------------------------------------------------------
-- supabase/schema.sql — run ONCE in Supabase: Dashboard → SQL Editor → New query
-- → paste this whole file → Run.
--
-- Security model:
--   * Participants (anonymous, using the public anon key) can READ sessions, READ
--     submissions of practice sessions (challenge results only after the reveal),
--     and INSERT a submission only while its session is 'open' and the timer runs.
--   * Only the logged-in presenter (any authenticated user — so DISABLE public
--     sign-ups, see README) can create/update sessions and delete submissions.
-- ---------------------------------------------------------------------------

create table if not exists public.sessions (
  id          uuid primary key default gen_random_uuid(),
  name        text not null default 'Lecture session' check (char_length(name) between 1 and 80),
  status      text not null default 'lobby' check (status in ('lobby', 'open', 'closed', 'archived')),
  kind        text not null default 'challenge' constraint sessions_kind_check check (kind in ('practice', 'challenge')),
  play_mode   text not null default 'both' constraint sessions_play_mode_check check (play_mode in ('both', 'team', 'solo')),
  ends_at     timestamptz,            -- countdown end; submissions close automatically
  revealed    boolean not null default false,   -- challenge results hidden until the reveal
  created_at  timestamptz not null default now()
);

create table if not exists public.submissions (
  id          uuid primary key default gen_random_uuid(),
  session_id  uuid not null references public.sessions(id) on delete cascade,
  team_name   text not null check (char_length(btrim(team_name)) between 1 and 30),
  mode        text not null default 'team' check (mode in ('team', 'solo')),
  members     text not null default '' check (char_length(members) <= 120),
  layout      jsonb not null check (pg_column_size(layout) < 4000),
  total       numeric(5,1) not null check (total between 0 and 100),
  breakdown   jsonb not null default '{}'::jsonb,
  penalties   jsonb not null default '[]'::jsonb,
  created_at  timestamptz not null default now()
);

-- One submission per team name per session (case-insensitive).
create unique index if not exists submissions_unique_team
  on public.submissions (session_id, lower(btrim(team_name)));
create index if not exists submissions_session_total on public.submissions (session_id, total desc);

alter table public.sessions    enable row level security;
alter table public.submissions enable row level security;

-- Sessions ------------------------------------------------------------------
drop policy if exists "sessions readable by everyone" on public.sessions;
create policy "sessions readable by everyone" on public.sessions
  for select using (true);

drop policy if exists "presenter manages sessions" on public.sessions;
create policy "presenter manages sessions" on public.sessions
  for all to authenticated using (true) with check (true);

-- Submissions ---------------------------------------------------------------
-- Participants see results only in practice sessions or after the reveal.
drop policy if exists "submissions readable by everyone" on public.submissions;
drop policy if exists "submissions readable when public" on public.submissions;
create policy "submissions readable when public" on public.submissions
  for select to anon
  using (exists (select 1 from public.sessions s where s.id = session_id and (s.kind = 'practice' or s.revealed)));

drop policy if exists "presenter reads submissions" on public.submissions;
create policy "presenter reads submissions" on public.submissions
  for select to authenticated using (true);

drop policy if exists "submit while session open" on public.submissions;
create policy "submit while session open" on public.submissions
  for insert to anon, authenticated
  with check (exists (
    select 1 from public.sessions s
    where s.id = session_id and s.status = 'open'
      and (s.ends_at is null or now() <= s.ends_at + interval '10 seconds')));

drop policy if exists "presenter deletes submissions" on public.submissions;
create policy "presenter deletes submissions" on public.submissions
  for delete to authenticated using (true);

-- Realtime (live leaderboard + session status) ------------------------------
do $$
begin
  begin alter publication supabase_realtime add table public.sessions;    exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.submissions; exception when duplicate_object then null; end;
end $$;
