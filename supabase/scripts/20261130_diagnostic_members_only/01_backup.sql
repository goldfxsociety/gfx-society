-- Read-only. "Diagnostic members only": backup of the session policies, function
-- bodies/config/grants, and diagnostic_questions column SELECT this change must
-- restore byte for byte (functions, config, grants and policies).
-- Expect on prod (read-only check 29 Nov 2026):
--   3 policies on diagnostic_sessions (view/insert/update own; insert+update
--     check auth.uid() = user_id only; no is_member).
--   submit_diagnostic_answer md5 8b97f32dc62f4589911345e56e12e08d
--   get_diagnostic_results    md5 7ce7ab33c8bc839e47e5dd5cb9c73ff2
--   skip_diagnostic_question  md5 79d472224af8a502443fb43c7ba85a59 (unchanged by this set)
--   all three: search_path=public, pg_temp; EXECUTE for authenticated only (not anon)
--   diagnostic_questions: no table SELECT; column SELECT for anon+authenticated on the
--     public columns only (not correct_index / explanation).
-- Save the result with the change record. 03_revert.sql restores the session
-- insert/update policies and the two rewritten functions to this snapshot.
select 'policy' as kind, tablename as name, policyname as detail, permissive, roles::text, cmd, qual, with_check,
       null as proconfig, null as src_md5, null as extra
  from pg_policies
 where schemaname = 'public' and tablename = 'diagnostic_sessions'
union all
select 'function', p.proname, pg_get_function_identity_arguments(p.oid), null, null, null, null, null,
       array_to_string(p.proconfig, ','), md5(p.prosrc),
       (select string_agg(r.rolname || ':' || a.privilege_type, ', ' order by r.rolname, a.privilege_type)
          from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
          join pg_roles r on r.oid = a.grantee)
  from pg_proc p
 where p.oid in (
   to_regprocedure('public.submit_diagnostic_answer(uuid,uuid,integer)'),
   to_regprocedure('public.get_diagnostic_results(uuid)'),
   to_regprocedure('public.skip_diagnostic_question(uuid,uuid)')
 )
union all
select 'questions_col_select', att.attname, null, null, null, null, null, null, null, null,
       'anon=' || has_column_privilege('anon', c.oid, att.attname, 'select')::text
       || ' authenticated=' || has_column_privilege('authenticated', c.oid, att.attname, 'select')::text
  from pg_attribute att
  join pg_class c on c.oid = att.attrelid
  join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relname = 'diagnostic_questions'
   and att.attnum > 0 and not att.attisdropped
union all
select 'acl', c.relname, null, null, null, null, null, null, null, null, c.relacl::text
  from pg_class c
 where c.oid in (
   'public.diagnostic_sessions'::regclass,
   'public.diagnostic_answers'::regclass,
   'public.diagnostic_questions'::regclass
 )
 order by 1, 2, 3;
