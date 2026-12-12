-- =====================================================================
-- UHP security test — proves one user cannot see another user's data.
-- Pretends to be a made-up stranger and counts what it can see.
-- Expected: stranger sees 0 rows everywhere, signed-out visitors have
-- no access, and the admin view shows the real rows do exist.
-- Changes nothing: results go into a temporary table that is dropped.
-- =====================================================================
begin;

create temp table uhp_rls_results (check_name text, result text, expected text) on commit drop;
grant insert, select on uhp_rls_results to authenticated;

-- Act as a stranger who is signed in
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated"}', true);

insert into uhp_rls_results select 'Profiles a stranger can see',   count(*)::text, '0' from public.profiles;
insert into uhp_rls_results select 'Consents a stranger can see',   count(*)::text, '0' from public.consents;
insert into uhp_rls_results select 'Conditions a stranger can see', count(*)::text, '0' from public.medical_conditions;

-- Back to admin
reset role;

insert into uhp_rls_results values
  ('Signed-out visitors can read profiles',   has_table_privilege('anon', 'public.profiles', 'select')::text,           'false'),
  ('Signed-out visitors can read conditions', has_table_privilege('anon', 'public.medical_conditions', 'select')::text, 'false');

insert into uhp_rls_results select 'Profiles that really exist (admin view)', count(*)::text, '1 or more' from public.profiles;

select check_name, result, expected,
       case when expected = '1 or more' then (result::int >= 1)::text
            else (result = expected)::text end as passed
from uhp_rls_results;

commit;
