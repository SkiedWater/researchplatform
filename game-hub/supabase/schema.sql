-- Draft Night — run this once in Supabase: Dashboard → SQL Editor → New query → paste → Run.

create table if not exists public.game_rooms (
  code        text primary key,
  version     int  not null default 1,
  state       jsonb not null,
  updated_at  timestamptz not null default now()
);

create table if not exists public.game_profiles (
  id          uuid primary key,
  username    text not null,
  avatar      text not null,
  color       text not null,
  wins        int  not null default 0,
  games       int  not null default 0,
  token_hash  text not null,
  created_at  timestamptz not null default now()
);

-- Usernames are unique ignoring case.
create unique index if not exists game_profiles_username_lower on public.game_profiles (lower(username));

-- The server uses the service-role key for all writes. Browsers only need to
-- *read* rooms (for realtime updates); profiles (with token hashes) stay private.
alter table public.game_rooms enable row level security;
alter table public.game_profiles enable row level security;

drop policy if exists "rooms are readable" on public.game_rooms;
create policy "rooms are readable" on public.game_rooms for select to anon, authenticated using (true);

-- Push room changes to browsers in real time.
do $$
begin
  alter publication supabase_realtime add table public.game_rooms;
exception when duplicate_object then null;
end $$;

-- Optional housekeeping: delete rooms untouched for 2 days.
-- delete from public.game_rooms where updated_at < now() - interval '2 days';
