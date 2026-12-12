-- =====================================================================
-- UHP Milestone 4 — AI document scanner
-- * ai_extractions: what the AI read from a document (a DRAFT, never
--   treated as confirmed medical information)
-- * prescription_items / lab_results: values the USER has checked and
--   confirmed on the review screen
-- * confirm_extraction(): saves the user's confirmed values in one
--   all-or-nothing step, running with the user's own permissions (RLS)
-- Safe to re-run.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. AI EXTRACTIONS (drafts)
-- ---------------------------------------------------------------------
create table if not exists public.ai_extractions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  document_id  uuid not null references public.documents (id) on delete cascade,
  provider     text not null check (char_length(provider) <= 40),
  model        text not null check (char_length(model) <= 80),
  status       text not null default 'needs_review' check (status in ('needs_review', 'confirmed', 'discarded')),
  result       jsonb not null,
  created_at   timestamptz not null default now(),
  reviewed_at  timestamptz
);

create index if not exists ai_extractions_user_created_idx on public.ai_extractions (user_id, created_at desc);
create index if not exists ai_extractions_document_idx on public.ai_extractions (document_id);

alter table public.ai_extractions enable row level security;

drop policy if exists "extractions: read own" on public.ai_extractions;
create policy "extractions: read own" on public.ai_extractions
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "extractions: insert own" on public.ai_extractions;
create policy "extractions: insert own" on public.ai_extractions
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.documents d where d.id = document_id and d.user_id = (select auth.uid()))
  );

drop policy if exists "extractions: update own" on public.ai_extractions;
create policy "extractions: update own" on public.ai_extractions
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------
-- 2. CONFIRMED PRESCRIPTION ITEMS
-- ---------------------------------------------------------------------
create table if not exists public.prescription_items (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  document_id   uuid not null references public.documents (id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 200),
  strength      text check (char_length(strength) <= 100),
  dosage        text check (char_length(dosage) <= 200),
  frequency     text check (char_length(frequency) <= 200),
  duration      text check (char_length(duration) <= 100),
  instructions  text check (char_length(instructions) <= 500),
  created_at    timestamptz not null default now()
);
create index if not exists prescription_items_doc_idx on public.prescription_items (document_id);
create index if not exists prescription_items_user_idx on public.prescription_items (user_id);

-- ---------------------------------------------------------------------
-- 3. CONFIRMED LAB RESULTS
-- ---------------------------------------------------------------------
create table if not exists public.lab_results (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  document_id  uuid not null references public.documents (id) on delete cascade,
  test_name    text not null check (char_length(test_name) between 1 and 200),
  value_text   text not null check (char_length(value_text) between 1 and 100),
  value_num    numeric,
  unit         text check (char_length(unit) <= 50),
  ref_text     text check (char_length(ref_text) <= 100),
  ref_low      numeric,
  ref_high     numeric,
  flag         text check (flag in ('low', 'normal', 'high', 'abnormal', 'unknown')),
  result_date  date,
  created_at   timestamptz not null default now()
);
create index if not exists lab_results_doc_idx on public.lab_results (document_id);
create index if not exists lab_results_user_test_idx on public.lab_results (user_id, test_name, result_date desc);

-- RLS for both confirmed-value tables
alter table public.prescription_items enable row level security;
alter table public.lab_results enable row level security;

drop policy if exists "rx items: own" on public.prescription_items;
create policy "rx items: own" on public.prescription_items
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.documents d where d.id = document_id and d.user_id = (select auth.uid()))
  );

drop policy if exists "lab results: own" on public.lab_results;
create policy "lab results: own" on public.lab_results
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.documents d where d.id = document_id and d.user_id = (select auth.uid()))
  );

revoke all on public.ai_extractions, public.prescription_items, public.lab_results from anon;
grant select, insert, update on public.ai_extractions to authenticated;
grant select, insert, update, delete on public.prescription_items, public.lab_results to authenticated;

-- ---------------------------------------------------------------------
-- 4. CONFIRM AN EXTRACTION — all or nothing, with the user's own rights
-- ---------------------------------------------------------------------
-- p_details   : {"category","title","doc_date","provider_name","doctor_name","department"}
-- p_medicines : [{"name","strength","dosage","frequency","duration","instructions"}, ...]
-- p_results   : [{"test_name","value_text","value_num","unit","ref_text","ref_low","ref_high","flag"}, ...]
create or replace function public.confirm_extraction(
  p_extraction_id uuid,
  p_details jsonb,
  p_medicines jsonb default '[]'::jsonb,
  p_results jsonb default '[]'::jsonb
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_doc uuid;
  v_date date;
begin
  select e.document_id into v_doc
  from public.ai_extractions e
  where e.id = p_extraction_id and e.status = 'needs_review';

  if v_doc is null then
    raise exception 'This scan was already confirmed or discarded.';
  end if;

  v_date := nullif(p_details ->> 'doc_date', '')::date;

  update public.documents set
    category      = coalesce(nullif(p_details ->> 'category', ''), category),
    title         = coalesce(nullif(left(p_details ->> 'title', 200), ''), title),
    doc_date      = coalesce(v_date, doc_date),
    provider_name = nullif(left(p_details ->> 'provider_name', 200), ''),
    doctor_name   = nullif(left(p_details ->> 'doctor_name', 200), ''),
    department    = nullif(left(p_details ->> 'department', 100), ''),
    status        = 'confirmed'
  where id = v_doc;

  -- replace any earlier confirmed values for this document
  delete from public.prescription_items where document_id = v_doc;
  delete from public.lab_results where document_id = v_doc;

  insert into public.prescription_items (document_id, name, strength, dosage, frequency, duration, instructions)
  select v_doc,
         left(m ->> 'name', 200),
         nullif(left(m ->> 'strength', 100), ''),
         nullif(left(m ->> 'dosage', 200), ''),
         nullif(left(m ->> 'frequency', 200), ''),
         nullif(left(m ->> 'duration', 100), ''),
         nullif(left(m ->> 'instructions', 500), '')
  from jsonb_array_elements(coalesce(p_medicines, '[]'::jsonb)) m
  where coalesce(trim(m ->> 'name'), '') <> '';

  insert into public.lab_results (document_id, test_name, value_text, value_num, unit, ref_text, ref_low, ref_high, flag, result_date)
  select v_doc,
         left(r ->> 'test_name', 200),
         left(r ->> 'value_text', 100),
         case when (r ->> 'value_num') ~ '^-?[0-9]+(\.[0-9]+)?$' then (r ->> 'value_num')::numeric end,
         nullif(left(r ->> 'unit', 50), ''),
         nullif(left(r ->> 'ref_text', 100), ''),
         case when (r ->> 'ref_low') ~ '^-?[0-9]+(\.[0-9]+)?$' then (r ->> 'ref_low')::numeric end,
         case when (r ->> 'ref_high') ~ '^-?[0-9]+(\.[0-9]+)?$' then (r ->> 'ref_high')::numeric end,
         case when r ->> 'flag' in ('low', 'normal', 'high', 'abnormal', 'unknown') then r ->> 'flag' else 'unknown' end,
         v_date
  from jsonb_array_elements(coalesce(p_results, '[]'::jsonb)) r
  where coalesce(trim(r ->> 'test_name'), '') <> '' and coalesce(trim(r ->> 'value_text'), '') <> '';

  update public.ai_extractions set status = 'confirmed', reviewed_at = now() where id = p_extraction_id;
end;
$$;

revoke all on function public.confirm_extraction(uuid, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.confirm_extraction(uuid, jsonb, jsonb, jsonb) to authenticated;
