-- =====================================================================
-- UHP Milestone 8 — Insights
-- * lab_explanations: saved AI explanations of a lab test, so the same
--   explanation is not paid for twice. Replaced when a newer result exists.
-- * ai_usage: two new kinds ('lab_explain', 'summary') for daily limits.
-- Row-Level Security: every user sees and changes only their own rows.
-- Safe to re-run.
-- =====================================================================

-- 1. New AI usage kinds
alter table public.ai_usage drop constraint if exists ai_usage_kind_check;
alter table public.ai_usage add constraint ai_usage_kind_check
  check (kind in ('preview_classify', 'document_read', 'lab_explain', 'summary'));

-- 2. Saved lab explanations
create table if not exists public.lab_explanations (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  test_key          text not null check (char_length(test_key) between 1 and 200), -- lower-case test name
  latest_result_id  uuid not null references public.lab_results (id) on delete cascade,
  result_count      integer not null check (result_count between 1 and 100),
  content           jsonb not null,
  model             text not null check (char_length(model) <= 100),
  created_at        timestamptz not null default now(),
  constraint lab_explanations_one_per_test unique (user_id, test_key)
);

alter table public.lab_explanations enable row level security;

drop policy if exists "lab explanations: read own" on public.lab_explanations;
create policy "lab explanations: read own" on public.lab_explanations
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "lab explanations: insert own" on public.lab_explanations;
create policy "lab explanations: insert own" on public.lab_explanations
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.lab_results r where r.id = latest_result_id and r.user_id = (select auth.uid()))
  );

drop policy if exists "lab explanations: update own" on public.lab_explanations;
create policy "lab explanations: update own" on public.lab_explanations
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.lab_results r where r.id = latest_result_id and r.user_id = (select auth.uid()))
  );

drop policy if exists "lab explanations: delete own" on public.lab_explanations;
create policy "lab explanations: delete own" on public.lab_explanations
  for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.lab_explanations from anon;
grant select, insert, update, delete on public.lab_explanations to authenticated;
