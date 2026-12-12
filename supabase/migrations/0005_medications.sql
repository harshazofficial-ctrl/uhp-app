-- =====================================================================
-- UHP Milestone 5 — Medications and dose log
-- * medications: what the user takes, when, and for how long
-- * dose_logs:   one row per dose the user marks as taken or skipped
-- Times are stored as the user's local clock time ("08:00") and doses by
-- local date, so reminders stay correct when travelling between time zones
-- (UK <-> India): "the 8 am dose on 9 Dec" means 8 am wherever you are.
-- Row-Level Security: every user sees and changes only their own rows.
-- Safe to re-run.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. VALIDATION HELPERS (used by check constraints)
-- ---------------------------------------------------------------------
create or replace function public.uhp_valid_times(t text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(array_length(t, 1), 0) <= 8
     and coalesce((select bool_and(x ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') from unnest(t) as x), true);
$$;

create or replace function public.uhp_valid_days(d smallint[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  -- 1 = Sunday ... 7 = Saturday (same numbering the phone uses for reminders)
  select d is null
      or (coalesce(array_length(d, 1), 0) between 1 and 7
          and (select bool_and(x between 1 and 7) from unnest(d) as x));
$$;

-- ---------------------------------------------------------------------
-- 2. MEDICATIONS
-- ---------------------------------------------------------------------
create table if not exists public.medications (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name            text not null check (char_length(name) between 1 and 200),
  strength        text check (char_length(strength) <= 100),
  form            text check (form in ('tablet', 'capsule', 'liquid', 'injection', 'drops', 'inhaler', 'cream', 'other')),
  dose            text check (char_length(dose) <= 100),
  instructions    text check (char_length(instructions) <= 500),
  as_needed       boolean not null default false,
  times           text[] not null default '{}' check (public.uhp_valid_times(times)),
  days            smallint[] check (public.uhp_valid_days(days)), -- null = every day
  start_date      date not null default current_date,
  end_date        date,
  reminders       boolean not null default true,
  status          text not null default 'active' check (status in ('active', 'paused', 'stopped')),
  source_item_id  uuid references public.prescription_items (id) on delete set null,
  document_id     uuid references public.documents (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint medications_dates_ok check (end_date is null or end_date >= start_date),
  constraint medications_schedule_ok check (as_needed or coalesce(array_length(times, 1), 0) >= 1)
);

create index if not exists medications_user_idx on public.medications (user_id, status);
create index if not exists medications_source_idx on public.medications (source_item_id);

alter table public.medications enable row level security;

drop policy if exists "medications: read own" on public.medications;
create policy "medications: read own" on public.medications
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "medications: insert own" on public.medications;
create policy "medications: insert own" on public.medications
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and (source_item_id is null or exists (
      select 1 from public.prescription_items p where p.id = source_item_id and p.user_id = (select auth.uid())))
    and (document_id is null or exists (
      select 1 from public.documents d where d.id = document_id and d.user_id = (select auth.uid())))
  );

drop policy if exists "medications: update own" on public.medications;
create policy "medications: update own" on public.medications
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (source_item_id is null or exists (
      select 1 from public.prescription_items p where p.id = source_item_id and p.user_id = (select auth.uid())))
    and (document_id is null or exists (
      select 1 from public.documents d where d.id = document_id and d.user_id = (select auth.uid())))
  );

drop policy if exists "medications: delete own" on public.medications;
create policy "medications: delete own" on public.medications
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------
-- 3. DOSE LOG (taken / skipped)
-- ---------------------------------------------------------------------
create table if not exists public.dose_logs (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  medication_id  uuid not null references public.medications (id) on delete cascade,
  dose_date      date not null,
  dose_time      text not null check (dose_time ~ '^(([01][0-9]|2[0-3]):[0-5][0-9]|as-needed-[0-9]{13})$'),
  status         text not null check (status in ('taken', 'skipped')),
  logged_at      timestamptz not null default now(),
  constraint dose_logs_one_per_dose unique (medication_id, dose_date, dose_time)
);

create index if not exists dose_logs_user_date_idx on public.dose_logs (user_id, dose_date);

alter table public.dose_logs enable row level security;

drop policy if exists "dose logs: read own" on public.dose_logs;
create policy "dose logs: read own" on public.dose_logs
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "dose logs: insert own" on public.dose_logs;
create policy "dose logs: insert own" on public.dose_logs
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.medications m where m.id = medication_id and m.user_id = (select auth.uid()))
  );

drop policy if exists "dose logs: update own" on public.dose_logs;
create policy "dose logs: update own" on public.dose_logs
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.medications m where m.id = medication_id and m.user_id = (select auth.uid()))
  );

drop policy if exists "dose logs: delete own" on public.dose_logs;
create policy "dose logs: delete own" on public.dose_logs
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------
-- 4. API ACCESS (auto-grant is off in this project, so grant explicitly)
-- ---------------------------------------------------------------------
revoke all on public.medications from anon;
revoke all on public.dose_logs from anon;
grant select, insert, update, delete on public.medications to authenticated;
grant select, insert, update, delete on public.dose_logs to authenticated;
grant execute on function public.uhp_valid_times(text[]) to authenticated;
grant execute on function public.uhp_valid_days(smallint[]) to authenticated;
