-- Announcements: project leads (and admins) post project-wide notices.
-- Run this in the Supabase dashboard SQL editor (schema changes are manual
-- by convention — nothing in the repo migrates the database).
--
-- RLS follows the house rules: the database is the guard. Members can read,
-- only the lead/admin can post or delete, and the author can never be forged.

create table public.announcements (
  id         uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  author_id  uuid references public.profiles(id),
  body       text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);

alter table public.announcements enable row level security;

create policy "members read announcements" on public.announcements
  for select using (public.can_view_project(project_id));

create policy "lead posts announcements" on public.announcements
  for insert with check (
    public.is_project_lead(project_id) and author_id = auth.uid()
  );

create policy "lead deletes announcements" on public.announcements
  for delete using (public.is_project_lead(project_id));
