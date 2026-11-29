-- Read-only. Before / after / after-revert check for "Academy members only" (ACCM-first gate spec v2).
-- One row per table (public.lessons, public.levels) plus one row for public.is_member().
-- BEFORE (prod 29 Nov 2026): state = PUBLIC   (policy "Published <t> are public", SELECT, roles {public},
--                                              qual (is_published = true); anon has SELECT).
-- AFTER apply:               state = MEMBERS  (policy "Published <t> are members only", SELECT, roles {authenticated},
--                                              qual is_published AND is_member(); anon has no SELECT).
-- AFTER revert:              same as BEFORE.
-- Anything else (extra policies, mixed state, anon grant out of step) = DRIFTED -> stop and send the output to the PR.
-- is_member(): state = UNCHANGED (md5 5ed45ac2c2cbad48d29853c856fcf0d6), execute for authenticated only.
with t(tbl) as (values ('lessons'), ('levels')),
pol as (
  select t.tbl,
         count(p.policyname) as n,
         bool_and(p.policyname = 'Published ' || t.tbl || ' are public' and p.permissive = 'PERMISSIVE' and p.cmd = 'SELECT'
                  and p.roles = '{public}'::name[] and p.qual = '(is_published = true)' and p.with_check is null) as is_public,
         bool_and(p.policyname = 'Published ' || t.tbl || ' are members only' and p.permissive = 'PERMISSIVE' and p.cmd = 'SELECT'
                  and p.roles = '{authenticated}'::name[] and replace(p.qual, 'public.', '') = '(is_published AND is_member())'
                  and p.with_check is null) as is_members,
         string_agg(p.policyname || ' | ' || p.cmd || ' | ' || p.roles::text || ' | ' || coalesce(p.qual, ''), ' ;; ') as policies
    from t left join pg_policies p on p.schemaname = 'public' and p.tablename = t.tbl
   group by t.tbl
)
select 'public.' || pol.tbl as obj,
       case
         when pol.n = 1 and pol.is_public and has_table_privilege('anon', 'public.' || pol.tbl, 'select') then 'PUBLIC'
         when pol.n = 1 and pol.is_members and not has_table_privilege('anon', 'public.' || pol.tbl, 'select') then 'MEMBERS'
         else 'DRIFTED'
       end as state,
       has_table_privilege('anon', 'public.' || pol.tbl, 'select') as anon_select,
       has_table_privilege('authenticated', 'public.' || pol.tbl, 'select') as authenticated_select,
       (select c.relrowsecurity from pg_class c where c.oid = ('public.' || pol.tbl)::regclass) as rls_on,
       pol.policies
  from pol
union all
select 'public.is_member()',
       case when md5(p.prosrc) = '5ed45ac2c2cbad48d29853c856fcf0d6'
                 and has_function_privilege('authenticated', p.oid, 'execute')
                 and not has_function_privilege('anon', p.oid, 'execute') then 'UNCHANGED' else 'DRIFTED' end,
       null, null, null, md5(p.prosrc)
  from pg_proc p where p.oid = to_regprocedure('public.is_member()')
 order by 1;
