-- Revert "Diagnostic members only": restore the exact BEFORE session insert/update
-- policies and the live 29 Nov 2026 bodies, config and grants of
-- public.submit_diagnostic_answer and public.get_diagnostic_results
-- (byte for byte vs 01_backup.sql). skip_diagnostic_question, the SELECT policy,
-- and diagnostic_questions column grants are not changed by this set.
-- Re-runnable. One transaction. Aborts unless objects are in the AFTER shape
-- (or already BEFORE), so a later edit is never overwritten.

begin;

do $guard$
declare
  v_submit text;
  v_results text;
  v_skip text;
  v_member text;
  v_n int;
  v_ins_open boolean;
  v_ins_members boolean;
  v_upd_open boolean;
  v_upd_members boolean;
  v_sel_ok boolean;
  v_submit_open constant text := '8b97f32dc62f4589911345e56e12e08d';
  v_results_open constant text := '7ce7ab33c8bc839e47e5dd5cb9c73ff2';
  v_submit_members constant text := 'ad443b6048af9ca49a69772645ec7bad';
  v_results_members constant text := '403b35cef50fdc972250474d6fe8c4ad';
  v_skip_md5 constant text := '79d472224af8a502443fb43c7ba85a59';
  v_member_md5 constant text := '5ed45ac2c2cbad48d29853c856fcf0d6';
begin
  select md5(prosrc) into v_submit from pg_proc where oid = to_regprocedure('public.submit_diagnostic_answer(uuid,uuid,integer)');
  select md5(prosrc) into v_results from pg_proc where oid = to_regprocedure('public.get_diagnostic_results(uuid)');
  select md5(prosrc) into v_skip from pg_proc where oid = to_regprocedure('public.skip_diagnostic_question(uuid,uuid)');
  select md5(prosrc) into v_member from pg_proc where oid = to_regprocedure('public.is_member()');

  if v_member is distinct from v_member_md5
     or has_function_privilege('anon', 'public.is_member()', 'execute')
     or not has_function_privilege('authenticated', 'public.is_member()', 'execute') then
    raise exception 'public.is_member() drifted (md5 %). Nothing written.', coalesce(v_member, 'MISSING');
  end if;
  if v_skip is distinct from v_skip_md5 then
    raise exception 'public.skip_diagnostic_question drifted (md5 %). Nothing written.', coalesce(v_skip, 'MISSING');
  end if;

  select count(*) into v_n from pg_policies where schemaname = 'public' and tablename = 'diagnostic_sessions';
  select bool_and(permissive = 'PERMISSIVE' and roles = '{public}'::name[] and cmd = 'INSERT'
                  and qual is null and with_check = '(auth.uid() = user_id)')
    into v_ins_open
    from pg_policies
   where schemaname = 'public' and tablename = 'diagnostic_sessions'
     and policyname = 'users can insert own diagnostic sessions';
  select bool_and(permissive = 'PERMISSIVE' and roles = '{public}'::name[] and cmd = 'INSERT'
                  and replace(with_check, 'public.', '') in (
                    '((auth.uid() = user_id) AND is_member())',
                    '(auth.uid() = user_id AND is_member())'
                  ))
    into v_ins_members
    from pg_policies
   where schemaname = 'public' and tablename = 'diagnostic_sessions'
     and policyname = 'users can insert own diagnostic sessions';
  select bool_and(permissive = 'PERMISSIVE' and roles = '{public}'::name[] and cmd = 'UPDATE'
                  and qual = '(auth.uid() = user_id)' and with_check = '(auth.uid() = user_id)')
    into v_upd_open
    from pg_policies
   where schemaname = 'public' and tablename = 'diagnostic_sessions'
     and policyname = 'users can update own diagnostic sessions';
  select bool_and(permissive = 'PERMISSIVE' and roles = '{public}'::name[] and cmd = 'UPDATE'
                  and replace(qual, 'public.', '') in (
                    '((auth.uid() = user_id) AND is_member())',
                    '(auth.uid() = user_id AND is_member())'
                  )
                  and replace(with_check, 'public.', '') in (
                    '((auth.uid() = user_id) AND is_member())',
                    '(auth.uid() = user_id AND is_member())'
                  ))
    into v_upd_members
    from pg_policies
   where schemaname = 'public' and tablename = 'diagnostic_sessions'
     and policyname = 'users can update own diagnostic sessions';
  select bool_and(permissive = 'PERMISSIVE' and roles = '{public}'::name[] and cmd = 'SELECT'
                  and qual = '(auth.uid() = user_id)' and with_check is null)
    into v_sel_ok
    from pg_policies
   where schemaname = 'public' and tablename = 'diagnostic_sessions'
     and policyname = 'users can view own diagnostic sessions';

  if v_n = 3 and coalesce(v_sel_ok, false) and coalesce(v_ins_members, false) and coalesce(v_upd_members, false)
     and v_submit = v_submit_members and v_results = v_results_members then
    raise notice 'diagnostic sessions + grading RPCs: AFTER (members only) confirmed. Reverting.';
  elsif v_n = 3 and coalesce(v_sel_ok, false) and coalesce(v_ins_open, false) and coalesce(v_upd_open, false)
     and v_submit = v_submit_open and v_results = v_results_open then
    raise notice 'diagnostic sessions + grading RPCs: already open (BEFORE). Nothing to change.';
  else
    raise exception 'diagnostic sessions/RPCs are drifted or mixed (policies=%, submit=%, results=%). Nothing written.',
      v_n, coalesce(v_submit, 'MISSING'), coalesce(v_results, 'MISSING');
  end if;
end;
$guard$;

drop policy if exists "users can insert own diagnostic sessions" on public.diagnostic_sessions;
create policy "users can insert own diagnostic sessions" on public.diagnostic_sessions
  for insert with check (auth.uid() = user_id);

drop policy if exists "users can update own diagnostic sessions" on public.diagnostic_sessions;
create policy "users can update own diagnostic sessions" on public.diagnostic_sessions
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

create or replace function public.submit_diagnostic_answer(
  p_session_id uuid,
  p_question_id uuid,
  p_selected_index integer
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_correct_index integer;
  v_competency text;
  v_is_correct boolean;
begin
  -- Ownership check: this is the entire defense against one user
  -- submitting into another user's session.
  if not exists (
    select 1 from diagnostic_sessions
    where id = p_session_id and user_id = auth.uid()
  ) then
    raise exception 'not your session';
  end if;

  select correct_index, competency_key
    into v_correct_index, v_competency
    from diagnostic_questions
    where id = p_question_id and is_published = true;

  if v_correct_index is null then
    raise exception 'question not found or not published';
  end if;

  v_is_correct := (p_selected_index = v_correct_index);

  insert into diagnostic_answers (session_id, question_id, competency_key, selected_index, correct)
  values (p_session_id, p_question_id, v_competency, p_selected_index, v_is_correct)
  on conflict (session_id, question_id)
  do update set selected_index = excluded.selected_index,
                correct = excluded.correct,
                answered_at = now();

  insert into analytics_events (event_name, entity_id, metadata, user_id)
  values (
    'diagnostic_question_answered',
    p_question_id,
    jsonb_build_object('competency_key', v_competency, 'correct', v_is_correct, 'skipped', false),
    auth.uid()
  );

  return v_is_correct;
end;
$$;

create or replace function public.get_diagnostic_results(p_session_id uuid)
returns table (
  question_id uuid,
  question text,
  options jsonb,
  selected_index integer,
  correct boolean,
  correct_index integer,
  explanation text,
  competency_key text
)
language sql
security definer
set search_path = public, pg_temp
as $$
  select
    q.id,
    q.question,
    q.options,
    a.selected_index,
    a.correct,
    q.correct_index,
    q.explanation,
    q.competency_key
  from diagnostic_answers a
  join diagnostic_questions q on q.id = a.question_id
  join diagnostic_sessions s on s.id = a.session_id
  where a.session_id = p_session_id
    and s.user_id = auth.uid()
    and s.status = 'completed';
$$;

revoke execute on function public.submit_diagnostic_answer(uuid, uuid, integer) from public, anon;
grant execute on function public.submit_diagnostic_answer(uuid, uuid, integer) to authenticated;
revoke execute on function public.get_diagnostic_results(uuid) from public, anon;
grant execute on function public.get_diagnostic_results(uuid) to authenticated;

do $check$
declare
  v_submit text;
  v_results text;
  v_n int;
  v_ins_open boolean;
  v_upd_open boolean;
  v_sel_ok boolean;
  v_submit_open constant text := '8b97f32dc62f4589911345e56e12e08d';
  v_results_open constant text := '7ce7ab33c8bc839e47e5dd5cb9c73ff2';
begin
  select md5(prosrc) into v_submit from pg_proc where oid = to_regprocedure('public.submit_diagnostic_answer(uuid,uuid,integer)');
  select md5(prosrc) into v_results from pg_proc where oid = to_regprocedure('public.get_diagnostic_results(uuid)');
  select count(*) into v_n from pg_policies where schemaname = 'public' and tablename = 'diagnostic_sessions';
  select bool_and(cmd = 'INSERT' and qual is null and with_check = '(auth.uid() = user_id)')
    into v_ins_open
    from pg_policies
   where schemaname = 'public' and tablename = 'diagnostic_sessions'
     and policyname = 'users can insert own diagnostic sessions';
  select bool_and(cmd = 'UPDATE' and qual = '(auth.uid() = user_id)' and with_check = '(auth.uid() = user_id)')
    into v_upd_open
    from pg_policies
   where schemaname = 'public' and tablename = 'diagnostic_sessions'
     and policyname = 'users can update own diagnostic sessions';
  select bool_and(cmd = 'SELECT' and qual = '(auth.uid() = user_id)' and with_check is null)
    into v_sel_ok
    from pg_policies
   where schemaname = 'public' and tablename = 'diagnostic_sessions'
     and policyname = 'users can view own diagnostic sessions';

  if v_n <> 3 or not coalesce(v_sel_ok, false) or not coalesce(v_ins_open, false) or not coalesce(v_upd_open, false)
     or v_submit is distinct from v_submit_open or v_results is distinct from v_results_open
     or has_function_privilege('anon', 'public.submit_diagnostic_answer(uuid,uuid,integer)', 'execute')
     or not has_function_privilege('authenticated', 'public.submit_diagnostic_answer(uuid,uuid,integer)', 'execute')
     or has_function_privilege('anon', 'public.get_diagnostic_results(uuid)', 'execute')
     or not has_function_privilege('authenticated', 'public.get_diagnostic_results(uuid)', 'execute')
     or (select array_to_string(proconfig, ',') from pg_proc where oid = to_regprocedure('public.submit_diagnostic_answer(uuid,uuid,integer)'))
        is distinct from 'search_path=public, pg_temp'
     or (select array_to_string(proconfig, ',') from pg_proc where oid = to_regprocedure('public.get_diagnostic_results(uuid)'))
        is distinct from 'search_path=public, pg_temp' then
    raise exception 'post-revert check failed (policies=%, submit=%, results=%). Transaction aborted.',
      v_n, coalesce(v_submit, 'MISSING'), coalesce(v_results, 'MISSING');
  end if;
  raise notice 'Restored diagnostic session insert/update policies and the previous submit/get_diagnostic_results bodies, config and grants.';
end;
$check$;

commit;
