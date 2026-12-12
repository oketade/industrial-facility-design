-- ---------------------------------------------------------------------------
-- supabase/upgrade-1-timer-modes-reveal.sql
-- Run ONCE in Supabase → SQL Editor → New query → paste → Run.
-- Safe to run more than once. (Already included in schema.sql for new projects.)
--
-- Adds:  practice/challenge sessions, team/solo setting, countdown timer,
--        hidden results until the presenter reveals them.
-- ---------------------------------------------------------------------------

alter table public.sessions add column if not exists kind      text not null default 'challenge';
alter table public.sessions add column if not exists play_mode text not null default 'both';
alter table public.sessions add column if not exists ends_at   timestamptz;
alter table public.sessions add column if not exists revealed  boolean not null default false;

alter table public.sessions drop constraint if exists sessions_kind_check;
alter table public.sessions add  constraint sessions_kind_check check (kind in ('practice', 'challenge'));
alter table public.sessions drop constraint if exists sessions_play_mode_check;
alter table public.sessions add  constraint sessions_play_mode_check check (play_mode in ('both', 'team', 'solo'));

-- Participants may read results only in practice sessions or after the reveal.
-- The logged-in presenter can always read everything.
drop policy if exists "submissions readable by everyone" on public.submissions;
drop policy if exists "submissions readable when public" on public.submissions;
create policy "submissions readable when public" on public.submissions
  for select to anon
  using (exists (select 1 from public.sessions s where s.id = session_id and (s.kind = 'practice' or s.revealed)));

drop policy if exists "presenter reads submissions" on public.submissions;
create policy "presenter reads submissions" on public.submissions
  for select to authenticated using (true);

-- Submissions close by themselves when the timer runs out (10 s grace for slow networks).
drop policy if exists "submit while session open" on public.submissions;
create policy "submit while session open" on public.submissions
  for insert to anon, authenticated
  with check (exists (
    select 1 from public.sessions s
    where s.id = session_id and s.status = 'open'
      and (s.ends_at is null or now() <= s.ends_at + interval '10 seconds')));
