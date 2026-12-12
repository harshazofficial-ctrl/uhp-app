-- =====================================================================
-- UHP Milestone 2 — profiles, consents, medical history
-- Every table: owned by one user, Row-Level Security ON, and policies
-- that only let a signed-in user touch their OWN rows.
-- Safe to re-run (uses IF NOT EXISTS / DROP ... IF EXISTS).
-- =====================================================================

-- Keeps updated_at current on every UPDATE
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 1. PROFILES — one row per user (id = the auth user id)
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id                          uuid primary key references auth.users (id) on delete cascade,
  full_name                   text not null default '' check (char_length(full_name) <= 120),
  date_of_birth               date check (date_of_birth >= date '1900-01-01'),
  gender                      text check (gender in ('female', 'male', 'other', 'prefer_not')),
  blood_group                 text check (blood_group in ('A+','A-','B+','B-','AB+','AB-','O+','O-','unknown')),
  height_cm                   numeric(5,1) check (height_cm between 30 and 260),
  weight_kg                   numeric(5,1) check (weight_kg between 1 and 400),
  phone                       text check (char_length(phone) <= 30),
  emergency_contact_name      text check (char_length(emergency_contact_name) <= 120),
  emergency_contact_phone     text check (char_length(emergency_contact_phone) <= 30),
  emergency_contact_relation  text check (char_length(emergency_contact_relation) <= 60),
  emergency_notes             text check (char_length(emergency_notes) <= 1000),
  units                       text not null default 'metric' check (units in ('metric', 'imperial')),
  language                    text not null default 'en' check (char_length(language) <= 10),
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now()
);

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;

drop policy if exists "profiles: read own" on public.profiles;
create policy "profiles: read own" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);

drop policy if exists "profiles: insert own" on public.profiles;
create policy "profiles: insert own" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);

drop policy if exists "profiles: update own" on public.profiles;
create policy "profiles: update own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);
-- No delete policy: deleting the account (Milestone 7) removes the profile via cascade.

-- Create a profile automatically whenever someone signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(left(new.raw_user_meta_data ->> 'full_name', 120), ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill profiles for accounts created before this migration
insert into public.profiles (id, full_name)
select id, coalesce(left(raw_user_meta_data ->> 'full_name', 120), '')
from auth.users
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- 2. CONSENTS — what the user agreed to, and which version
-- ---------------------------------------------------------------------
create table if not exists public.consents (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  consent_type  text not null check (consent_type in ('terms_privacy', 'ai_processing', 'reminders')),
  version       text not null check (char_length(version) <= 20),
  granted       boolean not null,
  decided_at    timestamptz not null default now(),
  unique (user_id, consent_type, version)
);

create index if not exists consents_user_idx on public.consents (user_id);

alter table public.consents enable row level security;

drop policy if exists "consents: read own" on public.consents;
create policy "consents: read own" on public.consents
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "consents: insert own" on public.consents;
create policy "consents: insert own" on public.consents
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "consents: update own" on public.consents;
create policy "consents: update own" on public.consents
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------
-- 3. MEDICAL HISTORY — conditions, allergies, surgeries,
--    family history, hospitalisations
-- ---------------------------------------------------------------------
create table if not exists public.medical_conditions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind         text not null check (kind in ('condition', 'allergy', 'surgery', 'family_history', 'hospitalisation')),
  name         text not null check (char_length(name) between 1 and 200),
  details      text check (char_length(details) <= 1000),
  occurred_on  date check (occurred_on >= date '1900-01-01'),
  status       text check (status in ('active', 'resolved')),
  severity     text check (severity in ('mild', 'moderate', 'severe')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists medical_conditions_user_kind_idx
  on public.medical_conditions (user_id, kind);

drop trigger if exists medical_conditions_set_updated_at on public.medical_conditions;
create trigger medical_conditions_set_updated_at
  before update on public.medical_conditions
  for each row execute function public.set_updated_at();

alter table public.medical_conditions enable row level security;

drop policy if exists "conditions: read own" on public.medical_conditions;
create policy "conditions: read own" on public.medical_conditions
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "conditions: insert own" on public.medical_conditions;
create policy "conditions: insert own" on public.medical_conditions
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "conditions: update own" on public.medical_conditions;
create policy "conditions: update own" on public.medical_conditions
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "conditions: delete own" on public.medical_conditions;
create policy "conditions: delete own" on public.medical_conditions
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------
-- 4. API ACCESS — only signed-in users; signed-out visitors get nothing
-- ---------------------------------------------------------------------
revoke all on public.profiles, public.consents, public.medical_conditions from anon;
grant select, insert, update          on public.profiles           to authenticated;
grant select, insert, update          on public.consents           to authenticated;
grant select, insert, update, delete  on public.medical_conditions to authenticated;
