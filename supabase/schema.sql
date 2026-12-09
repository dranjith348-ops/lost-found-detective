-- Lost & Found Detective — Supabase schema, RLS and storage
-- Run in the Supabase SQL editor.

create extension if not exists "pgcrypto";

create type user_role as enum ('student', 'staff', 'admin');
create type report_type as enum ('lost', 'found');
create type item_category as enum ('wallet','phone','laptop','id_card','bag','book','keys','watch','earbuds','other');
create type report_status as enum ('open','matched','verification','approved','returned','closed');
create type match_status as enum ('suggested','verification_pending','verified','rejected','approved','handed_over');

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default 'Anonymous',
  role user_role not null default 'student',
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

-- Role helper (security definer avoids RLS recursion)
create or replace function public.current_role_name() returns user_role
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid()
$$;

create table reports (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  type report_type not null,
  title text not null check (char_length(title) between 3 and 120),
  category item_category not null,
  description text not null check (char_length(description) between 10 and 2000),
  color text,
  brand text,
  distinguishing text,
  campus_location text not null,
  occurred_at timestamptz not null,
  image_path text,
  image_attributes jsonb,          -- Gemini-extracted visual attributes
  status report_status not null default 'open',
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create index reports_type_status_idx on reports(type, status);
create index reports_owner_idx on reports(owner_id);

-- Private ownership details are stored apart from the public report.
create table report_private_details (
  report_id uuid primary key references reports(id) on delete cascade,
  details text not null,           -- e.g. lock-screen wallpaper, serial hint
  created_at timestamptz not null default now()
);

create table matches (
  id uuid primary key default gen_random_uuid(),
  lost_report_id uuid not null references reports(id) on delete cascade,
  found_report_id uuid not null references reports(id) on delete cascade,
  score numeric(5,2) not null,
  breakdown jsonb not null,        -- per-signal scores
  matching_attributes text[] not null default '{}',
  conflicting_details text[] not null default '{}',
  explanation text not null,
  status match_status not null default 'suggested',
  created_at timestamptz not null default now(),
  unique (lost_report_id, found_report_id),
  check (lost_report_id <> found_report_id)
);

create table verification_questions (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references matches(id) on delete cascade,
  question text not null,
  created_at timestamptz not null default now()
);

create table verification_answers (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references verification_questions(id) on delete cascade,
  answerer_id uuid not null references profiles(id) on delete cascade,
  answer text not null,
  ai_assessment text,
  created_at timestamptz not null default now(),
  unique (question_id, answerer_id)
);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  match_id uuid references matches(id) on delete cascade,
  message text not null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create table app_settings (
  key text primary key,
  value jsonb not null
);
insert into app_settings(key, value) values
  ('match_threshold', '40'),
  ('weights', '{"image":0.25,"description":0.25,"attributes":0.20,"time":0.15,"location":0.15}')
on conflict do nothing;

-- ---------- Row Level Security ----------
alter table profiles enable row level security;
alter table reports enable row level security;
alter table report_private_details enable row level security;
alter table matches enable row level security;
alter table verification_questions enable row level security;
alter table verification_answers enable row level security;
alter table notifications enable row level security;
alter table app_settings enable row level security;

create policy "profiles read own or staff" on profiles for select
  using (id = auth.uid() or current_role_name() in ('staff','admin'));
create policy "profiles update own (not role)" on profiles for update
  using (id = auth.uid()) with check (id = auth.uid() and role = current_role_name());
create policy "admin manages profiles" on profiles for all
  using (current_role_name() = 'admin');

-- Public reports are visible to signed-in users; private details never are.
create policy "reports readable by authenticated" on reports for select
  using (auth.uid() is not null);
create policy "reports insert own" on reports for insert
  with check (owner_id = auth.uid());
create policy "reports update own or staff" on reports for update
  using (owner_id = auth.uid() or current_role_name() in ('staff','admin'));
create policy "reports delete own or admin" on reports for delete
  using (owner_id = auth.uid() or current_role_name() = 'admin');

create policy "private details owner only" on report_private_details for all
  using (exists (select 1 from reports r where r.id = report_id and r.owner_id = auth.uid()))
  with check (exists (select 1 from reports r where r.id = report_id and r.owner_id = auth.uid()));
create policy "private details staff read" on report_private_details for select
  using (current_role_name() in ('staff','admin'));

-- Matches: only participants, staff and admin. Writes happen server-side (service role).
create policy "matches participants" on matches for select using (
  current_role_name() in ('staff','admin') or exists (
    select 1 from reports r where r.id in (lost_report_id, found_report_id) and r.owner_id = auth.uid())
);
create policy "questions participants" on verification_questions for select using (
  exists (select 1 from matches m join reports r on r.id in (m.lost_report_id, m.found_report_id)
          where m.id = match_id and (r.owner_id = auth.uid() or current_role_name() in ('staff','admin')))
);
create policy "answers own or staff" on verification_answers for select using (
  answerer_id = auth.uid() or current_role_name() in ('staff','admin'));
create policy "notifications own" on notifications for select using (user_id = auth.uid());
create policy "notifications mark read" on notifications for update using (user_id = auth.uid());
create policy "settings read" on app_settings for select using (auth.uid() is not null);
create policy "settings admin write" on app_settings for all using (current_role_name() = 'admin');

-- Auto-create profile on signup (role always starts as student)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name, role)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', 'Student'), 'student');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Public stats for the landing page (no personal data)
create or replace view public_stats as
select
  (select count(*) from reports where type = 'lost')  as lost_reports,
  (select count(*) from reports where type = 'found') as found_reports,
  (select count(*) from reports where status = 'returned') as recovered,
  (select count(*) from matches) as matches_suggested;
grant select on public_stats to anon, authenticated;

-- Storage: private bucket; backend issues signed URLs
insert into storage.buckets (id, name, public) values ('item-images', 'item-images', false)
on conflict do nothing;
create policy "upload own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'item-images' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "read item images" on storage.objects for select to authenticated
  using (bucket_id = 'item-images');
