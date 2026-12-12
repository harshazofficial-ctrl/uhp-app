-- =====================================================================
-- UHP — Nearby care (hospitals, specialists, pharmacies, labs)
-- Adds 'places_search' to the usage counter so each user has a daily
-- limit on map searches. No search content or location is stored.
-- Safe to re-run.
-- =====================================================================
alter table public.ai_usage drop constraint if exists ai_usage_kind_check;
alter table public.ai_usage add constraint ai_usage_kind_check
  check (kind in ('preview_classify', 'document_read', 'lab_explain', 'summary', 'places_search'));
