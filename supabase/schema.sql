-- Leave Calendar schema
-- Apply in the Supabase SQL editor. Safe to review/adjust to match your live
-- project before running; written to match the client queries in src/.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.teams (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  invite_code text not null unique,
  owner_id    uuid not null references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now()
);

create table if not exists public.team_members (
  team_id      uuid not null references public.teams(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  color        text not null,
  display_name text,
  primary key (team_id, user_id)
);

create table if not exists public.leave_days (
  id       uuid primary key default gen_random_uuid(),
  user_id  uuid not null references auth.users(id) on delete cascade,
  team_id  uuid not null references public.teams(id) on delete cascade,
  date     date not null,
  status   text not null check (status in ('planned', 'approved')),
  unique (user_id, team_id, date)
);

create index if not exists leave_days_team_id_idx on public.leave_days (team_id);
create index if not exists leave_days_team_date_idx on public.leave_days (team_id, date);

-- ---------------------------------------------------------------------------
-- Helper functions (security definer to avoid recursive RLS checks)
-- ---------------------------------------------------------------------------

create or replace function public.is_team_member(p_team_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.team_members
    where team_id = p_team_id and user_id = auth.uid()
  );
$$;

create or replace function public.is_team_owner(p_team_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.teams
    where id = p_team_id and owner_id = auth.uid()
  );
$$;

revoke all on function public.is_team_member(uuid) from public;
grant execute on function public.is_team_member(uuid) to authenticated;
revoke all on function public.is_team_owner(uuid) from public;
grant execute on function public.is_team_owner(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.leave_days enable row level security;

-- teams ---------------------------------------------------------------------

drop policy if exists "teams_select" on public.teams;
create policy "teams_select" on public.teams
  for select to authenticated
  using (owner_id = auth.uid() or public.is_team_member(id));

drop policy if exists "teams_insert" on public.teams;
create policy "teams_insert" on public.teams
  for insert to authenticated
  with check (owner_id = auth.uid());

-- Owners can rename/regenerate the invite code and transfer ownership.
drop policy if exists "teams_update" on public.teams;
create policy "teams_update" on public.teams
  for update to authenticated
  using (owner_id = auth.uid())
  with check (true);

drop policy if exists "teams_delete" on public.teams;
create policy "teams_delete" on public.teams
  for delete to authenticated
  using (owner_id = auth.uid());

-- team_members --------------------------------------------------------------

-- Any authenticated user may read member rows for colour allocation during
-- invite-code join; team ids themselves are only discoverable by members or
-- via the invite-code RPC.
drop policy if exists "team_members_select" on public.team_members;
create policy "team_members_select" on public.team_members
  for select to authenticated
  using (true);

drop policy if exists "team_members_insert" on public.team_members;
create policy "team_members_insert" on public.team_members
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "team_members_update" on public.team_members;
create policy "team_members_update" on public.team_members
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "team_members_delete" on public.team_members;
create policy "team_members_delete" on public.team_members
  for delete to authenticated
  using (user_id = auth.uid() or public.is_team_owner(team_id));

-- leave_days ----------------------------------------------------------------

drop policy if exists "leave_days_select" on public.leave_days;
create policy "leave_days_select" on public.leave_days
  for select to authenticated
  using (public.is_team_member(team_id));

drop policy if exists "leave_days_insert" on public.leave_days;
create policy "leave_days_insert" on public.leave_days
  for insert to authenticated
  with check (user_id = auth.uid() and public.is_team_member(team_id));

drop policy if exists "leave_days_update" on public.leave_days;
create policy "leave_days_update" on public.leave_days
  for update to authenticated
  using (user_id = auth.uid() and public.is_team_member(team_id))
  with check (user_id = auth.uid() and public.is_team_member(team_id));

-- Members may delete their own days (also after leaving the team); owners can
-- remove a removed member's days.
drop policy if exists "leave_days_delete" on public.leave_days;
create policy "leave_days_delete" on public.leave_days
  for delete to authenticated
  using (user_id = auth.uid() or public.is_team_owner(team_id));

-- ---------------------------------------------------------------------------
-- RPC: look up a team by invite code (used by joinTeam)
-- ---------------------------------------------------------------------------

create or replace function public.find_team_by_invite_code(code text)
returns setof public.teams
language sql
security definer
stable
set search_path = public
as $$
  select * from public.teams where invite_code = code limit 1;
$$;

revoke all on function public.find_team_by_invite_code(text) from public;
grant execute on function public.find_team_by_invite_code(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Table grants (Supabase's default privileges usually cover these)
-- ---------------------------------------------------------------------------

grant select, insert, update, delete on public.teams to authenticated;
grant select, insert, update, delete on public.team_members to authenticated;
grant select, insert, update, delete on public.leave_days to authenticated;

-- Remove the temporary debugging RPC if it was created in this project.
drop function if exists public.debug_auth();
