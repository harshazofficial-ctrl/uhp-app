-- =====================================================================
-- UHP Milestone 6 — Health tracking and timeline
-- * measurements:     vitals and daily wellness numbers the user enters
--                     (weight, blood pressure, heart rate, glucose, oxygen,
--                     temperature, water, steps, sleep, exercise)
-- * timeline_events:  things the user adds to their history by hand
--                     (appointments, vaccinations, tests, hospital visits…)
-- * profiles.water_goal_ml: daily water goal
-- "source" records where a number came from. Everything is 'manual' for
-- now; 'device' is reserved for Apple Health / wearables later, so the app
-- can always show what the user typed vs. what a device sent.
-- Row-Level Security: every user sees and changes only their own rows.
-- Safe to re-run.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. MEASUREMENTS
-- ---------------------------------------------------------------------
create table if not exists public.measurements (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  metric       text not null check (metric in (
                 'weight', 'blood_pressure', 'heart_rate', 'glucose', 'spo2',
                 'temperature', 'water', 'steps', 'sleep', 'exercise')),
  value        numeric(8,2) not null,
  value2       numeric(8,2),                 -- diastolic for blood pressure
  unit         text not null check (unit in ('kg', 'mmHg', 'bpm', 'mg/dL', 'mmol/L', '%', 'C', 'F', 'ml', 'steps', 'min')),
  context      text check (char_length(context) <= 40), -- e.g. fasting, resting, walk
  measured_at  timestamptz not null default now(),
  local_date   date not null,                -- the user's own calendar day (for daily totals)
  note         text check (char_length(note) <= 500),
  source       text not null default 'manual' check (source in ('manual', 'device', 'document')),
  created_at   timestamptz not null default now(),

  -- Each metric must use a sensible unit and a physically possible value.
  -- (These only stop typing mistakes; they say nothing about what is healthy.)
  constraint measurements_value_ok check (
    case metric
      when 'weight'         then unit = 'kg'     and value between 1 and 400
      when 'blood_pressure' then unit = 'mmHg'   and value between 40 and 300 and value2 between 20 and 200
      when 'heart_rate'     then unit = 'bpm'    and value between 20 and 250
      when 'glucose'        then (unit = 'mg/dL' and value between 10 and 1000)
                              or (unit = 'mmol/L' and value between 0.5 and 55)
      when 'spo2'           then unit = '%'      and value between 50 and 100
      when 'temperature'    then (unit = 'C' and value between 30 and 45)
                              or (unit = 'F' and value between 86 and 113)
      when 'water'          then unit = 'ml'     and value between 10 and 5000
      when 'steps'          then unit = 'steps'  and value between 1 and 150000
      when 'sleep'          then unit = 'min'    and value between 10 and 1440
      when 'exercise'       then unit = 'min'    and value between 1 and 1440
      else false
    end
  ),
  constraint measurements_value2_only_bp check (metric = 'blood_pressure' or value2 is null)
);

create index if not exists measurements_user_metric_idx on public.measurements (user_id, metric, measured_at desc);
create index if not exists measurements_user_day_idx on public.measurements (user_id, local_date);

alter table public.measurements enable row level security;

drop policy if exists "measurements: read own" on public.measurements;
create policy "measurements: read own" on public.measurements
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "measurements: insert own" on public.measurements;
create policy "measurements: insert own" on public.measurements
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "measurements: update own" on public.measurements;
create policy "measurements: update own" on public.measurements
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "measurements: delete own" on public.measurements;
create policy "measurements: delete own" on public.measurements
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------
-- 2. TIMELINE EVENTS (added by hand)
-- ---------------------------------------------------------------------
create table if not exists public.timeline_events (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind         text not null check (kind in ('appointment', 'vaccination', 'test', 'hospital_visit', 'diagnosis', 'surgery', 'other')),
  title        text not null check (char_length(title) between 1 and 200),
  details      text check (char_length(details) <= 1000),
  provider     text check (char_length(provider) <= 200),
  occurred_on  date not null check (occurred_on >= date '1900-01-01'),
  created_at   timestamptz not null default now()
);

create index if not exists timeline_events_user_idx on public.timeline_events (user_id, occurred_on desc);

alter table public.timeline_events enable row level security;

drop policy if exists "timeline events: read own" on public.timeline_events;
create policy "timeline events: read own" on public.timeline_events
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "timeline events: insert own" on public.timeline_events;
create policy "timeline events: insert own" on public.timeline_events
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "timeline events: update own" on public.timeline_events;
create policy "timeline events: update own" on public.timeline_events
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "timeline events: delete own" on public.timeline_events;
create policy "timeline events: delete own" on public.timeline_events
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------
-- 3. WATER GOAL on the profile
-- ---------------------------------------------------------------------
alter table public.profiles
  add column if not exists water_goal_ml integer not null default 2000
  check (water_goal_ml between 250 and 8000);

-- ---------------------------------------------------------------------
-- 4. API ACCESS (auto-grant is off in this project, so grant explicitly)
-- ---------------------------------------------------------------------
revoke all on public.measurements from anon;
revoke all on public.timeline_events from anon;
grant select, insert, update, delete on public.measurements to authenticated;
grant select, insert, update, delete on public.timeline_events to authenticated;
