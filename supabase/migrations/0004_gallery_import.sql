-- =====================================================================
-- UHP Milestone 4B — find medical documents in the photo gallery
-- * new consent "gallery_scan" (separate from single-document AI reading)
-- * documents remember where they came from, so the same photo is
--   never imported twice
-- * ai_usage: counts AI work per user for daily limits (no content stored)
-- Safe to re-run.
-- =====================================================================

-- 1. New consent type
alter table public.consents drop constraint if exists consents_consent_type_check;
alter table public.consents add constraint consents_consent_type_check
  check (consent_type in ('terms_privacy', 'ai_processing', 'reminders', 'gallery_scan'));

-- 2. Where a document came from
alter table public.documents add column if not exists source text not null default 'manual';
alter table public.documents drop constraint if exists documents_source_check;
alter table public.documents add constraint documents_source_check
  check (source in ('manual', 'gallery', 'files'));
alter table public.documents add column if not exists source_ref text check (char_length(source_ref) <= 300);

create unique index if not exists documents_user_source_ref_uidx
  on public.documents (user_id, source_ref)
  where source_ref is not null;

-- 3. AI usage counter (numbers only — never images or text)
create table if not exists public.ai_usage (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind        text not null check (kind in ('preview_classify', 'document_read')),
  units       integer not null check (units between 1 and 100),
  created_at  timestamptz not null default now()
);
create index if not exists ai_usage_user_kind_time_idx on public.ai_usage (user_id, kind, created_at desc);

alter table public.ai_usage enable row level security;

drop policy if exists "ai usage: read own" on public.ai_usage;
create policy "ai usage: read own" on public.ai_usage
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "ai usage: insert own" on public.ai_usage;
create policy "ai usage: insert own" on public.ai_usage
  for insert to authenticated with check ((select auth.uid()) = user_id);

revoke all on public.ai_usage from anon;
grant select, insert on public.ai_usage to authenticated;
