-- Read-only. "Academy members only": backup of the policies and grants this change replaces.
-- Expect 2 policy rows on prod (one per table) and 2 acl rows. Save the result with the change record.
-- Prod values on 29 Nov 2026 (read-only check):
--   lessons  "Published lessons are public"  PERMISSIVE SELECT {public} (is_published = true)
--   levels   "Published levels are public"   PERMISSIVE SELECT {public} (is_published = true)
--   relacl (both): {postgres=arwdDxtm/postgres,anon=arwdDxtm/postgres,authenticated=arwdDxtm/postgres,service_role=arwdDxtm/postgres}
-- 03_revert.sql recreates exactly these names, roles, quals and the anon SELECT grant.
select 'policy' as kind, tablename, policyname, permissive, roles::text, cmd, qual, with_check, null as relacl
  from pg_policies
 where schemaname = 'public' and tablename in ('lessons', 'levels')
union all
select 'acl', c.relname, null, null, null, null, null, null, c.relacl::text
  from pg_class c
 where c.oid in ('public.lessons'::regclass, 'public.levels'::regclass)
 order by 1, 2, 3;
