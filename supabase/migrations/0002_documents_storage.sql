-- =====================================================================
-- UHP Milestone 3 — health records (documents) + private file storage
-- * documents table: details about each uploaded file, owned by one user
-- * "documents" storage bucket: PRIVATE; each user's files live in a
--   folder named after their user id, and policies only allow access
--   to your own folder. No file is ever publicly reachable.
-- Safe to re-run.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. DOCUMENTS table
-- ---------------------------------------------------------------------
create table if not exists public.documents (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category       text not null default 'other'
                 check (category in ('lab_report', 'prescription', 'imaging', 'consultation', 'other')),
  title          text not null check (char_length(title) between 1 and 200),
  doc_date       date check (doc_date >= date '1900-01-01'),
  provider_name  text check (char_length(provider_name) <= 200),   -- hospital / clinic / lab
  doctor_name    text check (char_length(doctor_name) <= 200),
  department     text check (char_length(department) <= 100),
  notes          text check (char_length(notes) <= 2000),
  storage_path   text not null unique check (char_length(storage_path) <= 500),
  mime_type      text not null check (mime_type in ('image/jpeg', 'image/png', 'image/heic', 'application/pdf')),
  size_bytes     integer check (size_bytes between 0 and 20971520),
  page_count     integer not null default 1 check (page_count between 1 and 200),
  status         text not null default 'uploaded'
                 check (status in ('uploaded', 'processing', 'needs_review', 'confirmed')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  -- the file must sit inside the owner's own folder
  constraint documents_path_in_own_folder check (split_part(storage_path, '/', 1) = user_id::text)
);

create index if not exists documents_user_date_idx on public.documents (user_id, doc_date desc nulls last, created_at desc);
create index if not exists documents_user_category_idx on public.documents (user_id, category);

drop trigger if exists documents_set_updated_at on public.documents;
create trigger documents_set_updated_at
  before update on public.documents
  for each row execute function public.set_updated_at();

alter table public.documents enable row level security;

drop policy if exists "documents: read own" on public.documents;
create policy "documents: read own" on public.documents
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "documents: insert own" on public.documents;
create policy "documents: insert own" on public.documents
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "documents: update own" on public.documents;
create policy "documents: update own" on public.documents
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "documents: delete own" on public.documents;
create policy "documents: delete own" on public.documents
  for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.documents from anon;
grant select, insert, update, delete on public.documents to authenticated;

-- ---------------------------------------------------------------------
-- 2. PRIVATE STORAGE BUCKET for the files themselves
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 20971520,
        array['image/jpeg', 'image/png', 'image/heic', 'application/pdf'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Files are stored as  <user id>/<document id>/<file name>
drop policy if exists "documents bucket: read own folder" on storage.objects;
create policy "documents bucket: read own folder" on storage.objects
  for select to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "documents bucket: upload to own folder" on storage.objects;
create policy "documents bucket: upload to own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "documents bucket: update own folder" on storage.objects;
create policy "documents bucket: update own folder" on storage.objects
  for update to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "documents bucket: delete own folder" on storage.objects;
create policy "documents bucket: delete own folder" on storage.objects
  for delete to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
