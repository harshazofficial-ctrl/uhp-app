-- =====================================================================
-- UHP security check (Milestone 7) — all tables and files.
-- 1. Every table has Row-Level Security switched on.
-- 2. A signed-in stranger sees 0 rows in every table and 0 files.
-- 3. A stranger cannot write a row that belongs to someone else.
-- 4. Signed-out visitors have no access to any table.
-- 5. The documents file store is private.
-- Changes nothing: runs inside a transaction that is rolled back.
-- =====================================================================
begin;

create temp table uhp_check (check_name text, passed boolean, detail text) on commit drop;
grant insert, select on uhp_check to authenticated;

-- 1. RLS on for every UHP table
insert into uhp_check
select 'RLS on: ' || c.relname, c.relrowsecurity, case when c.relrowsecurity then 'on' else 'OFF' end
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
  and c.relname in ('profiles','consents','medical_conditions','documents','ai_extractions','prescription_items',
                    'lab_results','ai_usage','medications','dose_logs','measurements','timeline_events','lab_explanations');

-- 4. Signed-out visitors (anon) have no table privileges
insert into uhp_check
select 'No signed-out access: ' || t,
       not (has_table_privilege('anon', 'public.' || t, 'select')
         or has_table_privilege('anon', 'public.' || t, 'insert')
         or has_table_privilege('anon', 'public.' || t, 'update')
         or has_table_privilege('anon', 'public.' || t, 'delete')),
       ''
from unnest(array['profiles','consents','medical_conditions','documents','ai_extractions','prescription_items',
                  'lab_results','ai_usage','medications','dose_logs','measurements','timeline_events','lab_explanations']) as t;

-- 5. File store is private
insert into uhp_check
select 'Documents file store is private', not public, case when public then 'PUBLIC' else 'private' end
from storage.buckets where id = 'documents';

-- Remember a real account id (as admin) to test writing on its behalf.
select set_config('uhp.victim', (select id::text from auth.users order by created_at limit 1), true);

-- 2 & 3. Act as a signed-in stranger
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000000099","role":"authenticated"}', true);

insert into uhp_check select 'Stranger sees 0 profiles',            count(*) = 0, count(*)::text from public.profiles;
insert into uhp_check select 'Stranger sees 0 consents',            count(*) = 0, count(*)::text from public.consents;
insert into uhp_check select 'Stranger sees 0 conditions',          count(*) = 0, count(*)::text from public.medical_conditions;
insert into uhp_check select 'Stranger sees 0 documents',           count(*) = 0, count(*)::text from public.documents;
insert into uhp_check select 'Stranger sees 0 AI readings',         count(*) = 0, count(*)::text from public.ai_extractions;
insert into uhp_check select 'Stranger sees 0 prescription items',  count(*) = 0, count(*)::text from public.prescription_items;
insert into uhp_check select 'Stranger sees 0 lab results',         count(*) = 0, count(*)::text from public.lab_results;
insert into uhp_check select 'Stranger sees 0 AI usage rows',       count(*) = 0, count(*)::text from public.ai_usage;
insert into uhp_check select 'Stranger sees 0 medicines',           count(*) = 0, count(*)::text from public.medications;
insert into uhp_check select 'Stranger sees 0 dose logs',           count(*) = 0, count(*)::text from public.dose_logs;
insert into uhp_check select 'Stranger sees 0 measurements',        count(*) = 0, count(*)::text from public.measurements;
insert into uhp_check select 'Stranger sees 0 timeline events',     count(*) = 0, count(*)::text from public.timeline_events;
insert into uhp_check select 'Stranger sees 0 lab explanations',   count(*) = 0, count(*)::text from public.lab_explanations;
insert into uhp_check select 'Stranger sees 0 stored files',        count(*) = 0, count(*)::text from storage.objects where bucket_id = 'documents';

-- Try to write a reading for a different (real) user: must be refused.
do $$
declare victim uuid;
begin
  victim := current_setting('uhp.victim')::uuid; -- a real account, not the stranger
  begin
    insert into public.measurements (user_id, metric, value, unit, local_date)
    values (victim, 'heart_rate', 70, 'bpm', current_date);
    insert into uhp_check values ('Stranger cannot write for someone else', false, 'insert was allowed');
  exception when others then
    insert into uhp_check values ('Stranger cannot write for someone else', true, 'refused');
  end;
end $$;

reset role;

-- Admin view: confirm real data exists (so the zeros above mean something)
insert into uhp_check select 'Real profiles exist (admin view)', count(*) >= 1, count(*)::text from public.profiles;

select check_name, case when passed then 'PASS' else 'FAIL' end as result, detail
from uhp_check
order by passed, check_name;

rollback;
