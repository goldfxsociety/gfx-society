-- Read-only. Before / after / after-revert check for "Diagnostic members only".
-- One row per object. Anything unexpected = DRIFTED -> stop and send the output to the PR.
--
-- public.diagnostic_sessions
--   BEFORE (prod 29 Nov 2026): state = OPEN     (3 policies; view/insert/update own;
--                                                insert+update check auth.uid() = user_id only)
--   AFTER apply:               state = MEMBERS  (same 3 names; SELECT unchanged;
--                                                insert+update also require is_member())
--   AFTER revert:              same as BEFORE
--
-- public.submit_diagnostic_answer / public.get_diagnostic_results
--   BEFORE: state = OPEN     (md5 8b97f32dc62f4589911345e56e12e08d /
--                            7ce7ab33c8bc839e47e5dd5cb9c73ff2;
--                            search_path=public, pg_temp; EXECUTE for authenticated only)
--   AFTER:  state = MEMBERS  (md5 ad443b6048af9ca49a69772645ec7bad /
--                            403b35cef50fdc972250474d6fe8c4ad;
--                            same config and grants; both raise 'not a member' unless is_member())
--
-- public.skip_diagnostic_question, public.is_member(), public.diagnostic_questions
--   column SELECT: state = UNCHANGED (skip md5 79d472224af8a502443fb43c7ba85a59;
--   is_member md5 5ed45ac2c2cbad48d29853c856fcf0d6; no SELECT on correct_index / explanation).
with sess as (
  select
    count(*) as n,
    bool_and(policyname = 'users can view own diagnostic sessions' and permissive = 'PERMISSIVE'
             and roles = '{public}'::name[] and cmd = 'SELECT'
             and qual = '(auth.uid() = user_id)' and with_check is null)
      filter (where policyname = 'users can view own diagnostic sessions') as sel_ok,
    bool_and(permissive = 'PERMISSIVE' and roles = '{public}'::name[] and cmd = 'INSERT'
             and qual is null and with_check = '(auth.uid() = user_id)')
      filter (where policyname = 'users can insert own diagnostic sessions') as ins_open,
    bool_and(permissive = 'PERMISSIVE' and roles = '{public}'::name[] and cmd = 'INSERT'
             and qual is null
             and replace(with_check, 'public.', '') in (
               '((auth.uid() = user_id) AND is_member())',
               '(auth.uid() = user_id AND is_member())'
             ))
      filter (where policyname = 'users can insert own diagnostic sessions') as ins_members,
    bool_and(permissive = 'PERMISSIVE' and roles = '{public}'::name[] and cmd = 'UPDATE'
             and qual = '(auth.uid() = user_id)' and with_check = '(auth.uid() = user_id)')
      filter (where policyname = 'users can update own diagnostic sessions') as upd_open,
    bool_and(permissive = 'PERMISSIVE' and roles = '{public}'::name[] and cmd = 'UPDATE'
             and replace(qual, 'public.', '') in (
               '((auth.uid() = user_id) AND is_member())',
               '(auth.uid() = user_id AND is_member())'
             )
             and replace(with_check, 'public.', '') in (
               '((auth.uid() = user_id) AND is_member())',
               '(auth.uid() = user_id AND is_member())'
             ))
      filter (where policyname = 'users can update own diagnostic sessions') as upd_members,
    string_agg(policyname || ' | ' || cmd || ' | ' || roles::text || ' | '
               || coalesce(qual, '') || ' | ' || coalesce(with_check, ''), ' ;; ' order by cmd, policyname) as policies
    from pg_policies
   where schemaname = 'public' and tablename = 'diagnostic_sessions'
),
fn as (
  select p.proname,
         md5(p.prosrc) as src_md5,
         array_to_string(p.proconfig, ',') as proconfig,
         has_function_privilege('anon', p.oid, 'execute') as anon_exec,
         has_function_privilege('authenticated', p.oid, 'execute') as auth_exec
    from pg_proc p
   where p.oid in (
     to_regprocedure('public.submit_diagnostic_answer(uuid,uuid,integer)'),
     to_regprocedure('public.get_diagnostic_results(uuid)'),
     to_regprocedure('public.skip_diagnostic_question(uuid,uuid)'),
     to_regprocedure('public.is_member()')
   )
),
q as (
  select
    not exists (
      select 1 from (values ('correct_index'), ('explanation')) bad(col)
       where has_column_privilege('anon', 'public.diagnostic_questions', bad.col, 'select')
          or has_column_privilege('authenticated', 'public.diagnostic_questions', bad.col, 'select')
    )
    and not exists (
      select 1 from (values
        ('id'), ('question_key'), ('competency_key'), ('question'), ('options'),
        ('chart'), ('question_type'), ('difficulty'), ('order_index'), ('is_published')
      ) ok(col)
       where not has_column_privilege('anon', 'public.diagnostic_questions', ok.col, 'select')
          or not has_column_privilege('authenticated', 'public.diagnostic_questions', ok.col, 'select')
    )
    and not has_table_privilege('anon', 'public.diagnostic_questions', 'select')
    and not has_table_privilege('authenticated', 'public.diagnostic_questions', 'select') as grants_ok
)
select 'public.diagnostic_sessions' as obj,
       case
         when sess.n = 3 and sess.sel_ok and sess.ins_open and sess.upd_open then 'OPEN'
         when sess.n = 3 and sess.sel_ok and sess.ins_members and sess.upd_members then 'MEMBERS'
         else 'DRIFTED'
       end as state,
       sess.policies as detail
  from sess
union all
select 'public.submit_diagnostic_answer',
       case
         when fn.src_md5 = '8b97f32dc62f4589911345e56e12e08d' and fn.proconfig = 'search_path=public, pg_temp'
              and fn.auth_exec and not fn.anon_exec then 'OPEN'
         when fn.src_md5 = 'ad443b6048af9ca49a69772645ec7bad' and fn.proconfig = 'search_path=public, pg_temp'
              and fn.auth_exec and not fn.anon_exec then 'MEMBERS'
         else 'DRIFTED'
       end,
       fn.src_md5 || ' | ' || coalesce(fn.proconfig, '') || ' | anon_exec=' || fn.anon_exec::text || ' auth_exec=' || fn.auth_exec::text
  from fn where fn.proname = 'submit_diagnostic_answer'
union all
select 'public.get_diagnostic_results',
       case
         when fn.src_md5 = '7ce7ab33c8bc839e47e5dd5cb9c73ff2' and fn.proconfig = 'search_path=public, pg_temp'
              and fn.auth_exec and not fn.anon_exec then 'OPEN'
         when fn.src_md5 = '403b35cef50fdc972250474d6fe8c4ad' and fn.proconfig = 'search_path=public, pg_temp'
              and fn.auth_exec and not fn.anon_exec then 'MEMBERS'
         else 'DRIFTED'
       end,
       fn.src_md5 || ' | ' || coalesce(fn.proconfig, '') || ' | anon_exec=' || fn.anon_exec::text || ' auth_exec=' || fn.auth_exec::text
  from fn where fn.proname = 'get_diagnostic_results'
union all
select 'public.skip_diagnostic_question',
       case
         when fn.src_md5 = '79d472224af8a502443fb43c7ba85a59' and fn.proconfig = 'search_path=public, pg_temp'
              and fn.auth_exec and not fn.anon_exec then 'UNCHANGED'
         else 'DRIFTED'
       end,
       fn.src_md5 || ' | ' || coalesce(fn.proconfig, '') || ' | anon_exec=' || fn.anon_exec::text || ' auth_exec=' || fn.auth_exec::text
  from fn where fn.proname = 'skip_diagnostic_question'
union all
select 'public.is_member()',
       case
         when fn.src_md5 = '5ed45ac2c2cbad48d29853c856fcf0d6' and fn.proconfig = 'search_path=public, pg_temp'
              and fn.auth_exec and not fn.anon_exec then 'UNCHANGED'
         else 'DRIFTED'
       end,
       fn.src_md5
  from fn where fn.proname = 'is_member'
union all
select 'public.diagnostic_questions',
       case when q.grants_ok then 'UNCHANGED' else 'DRIFTED' end,
       'column SELECT: public cols only (no correct_index / explanation); no table SELECT'
  from q
 order by 1;
