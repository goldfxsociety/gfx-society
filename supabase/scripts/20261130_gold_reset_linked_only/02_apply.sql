-- GFX ACCM-first gate (spec v2): Gold Reset is Linked only. Removes the Explorer branch from
-- public.has_course_access and public.my_payment_info.
-- NOT APPLIED. Applying it to production needs QA PASS plus Jarvis's go.
-- Works from either start state and closes the Explorer branch in both:
--   S3   (Sprint 3, join-v2-consented Explorer branch)       has_course_access ad720de873a6e60b731727796270d76c, my_payment_info a47c4d5626326064ba71f0454bc2cdef
--   OPEN (20261129_explorer_gold_reset_open applied, prod)  has_course_access 342b92b973ac77bdc6e235dab5bc084d, my_payment_info 2169f0c1d58cfeabce7a5aa48ec9ddd4
-- Does not use or depend on 20261129's 03_revert.sql. Does not touch private.email_confirmed (kept, unused,
-- all privileges revoked) so 03_revert.sql here can tell which state to restore. No table, policy or grant change:
-- the same execute-to-authenticated-only grants are re-stated. Linked / paid / S8 owner paths unchanged.
-- Idempotent. One transaction. Aborts with RAISE EXCEPTION (writes nothing) on drifted or mixed bodies.
--
-- Expected AFTER body_md5 (md5(prosrc)):
--   public.has_course_access(uuid)  232a025051d4e000cf3b7701f24d86e3
--   public.my_payment_info(text)    686ff9bd62a4c1bd16b7e967f2596819

begin;

do $guard$
declare
  v_access text;
  v_pay    text;
  v_email  text;
begin
  select md5(prosrc) into v_access from pg_proc where oid = to_regprocedure('public.has_course_access(uuid)');
  select md5(prosrc) into v_pay    from pg_proc where oid = to_regprocedure('public.my_payment_info(text)');
  select md5(prosrc) into v_email  from pg_proc where oid = to_regprocedure('private.email_confirmed(uuid)');
  if v_access = '232a025051d4e000cf3b7701f24d86e3' and v_pay = '686ff9bd62a4c1bd16b7e967f2596819' then
    raise notice 'already Linked only. Replacing with the same bodies (no-op).';
    return;
  end if;
  if v_access = '342b92b973ac77bdc6e235dab5bc084d' and v_pay = '2169f0c1d58cfeabce7a5aa48ec9ddd4' and v_email = 'a04e3d5c44064d77f7c6754578975c5d' then
    raise notice 'OPEN state (20261129 applied) confirmed. Applying.';
    return;
  end if;
  if v_access = 'ad720de873a6e60b731727796270d76c' and v_pay = 'a47c4d5626326064ba71f0454bc2cdef' and v_email is null then
    raise notice 'S3 state (Sprint 3) confirmed. Applying.';
    return;
  end if;
  raise exception 'has_course_access / my_payment_info / email_confirmed are drifted or mixed (access=%, pay=%, email_confirmed=%). Nothing written. Send this back to the PR.',
    coalesce(v_access, 'MISSING'), coalesce(v_pay, 'MISSING'), coalesce(v_email, 'MISSING');
end;
$guard$;

create or replace function public.has_course_access(p_course_id uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select auth.uid() is not null and (
    private.owns_open_course(auth.uid(), p_course_id)
    or (public.is_member() and public.prereq_met(p_course_id) and exists (
      select 1 from public.training_courses c
      where c.id = p_course_id and c.status = 'open'
        and (c.price_php = 0 or exists (
          select 1 from public.course_purchases p
          where p.user_id = auth.uid() and p.course_id = c.id and p.status = 'approved')))));
  -- ACCM-first gate (spec v2): Linked only. No Explorer / Gold Reset branch. S8 owner path kept.
$$;
revoke all on function public.has_course_access(uuid) from public, anon;
grant execute on function public.has_course_access(uuid) to authenticated;

create or replace function public.my_payment_info(p_course_slug text)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare c public.training_courses; p public.course_purchases; v_state text;
begin
  if auth.uid() is null then return jsonb_build_object('state', 'not_member'); end if;
  select * into c from public.training_courses where slug = p_course_slug and status = 'open';
  -- S8: a delisted owner still sees 'approved' for a bought course; everything else needs membership.
  -- ACCM-first gate (spec v2): Linked only. No Explorer / Gold Reset branch.
  if not public.is_member() and not (c.id is not null and private.owns_open_course(auth.uid(), c.id)) then
    return jsonb_build_object('state', 'not_member');
  end if;
  if c.id is null then return jsonb_build_object('state', 'not_found'); end if;
  select * into p from public.course_purchases where user_id = auth.uid() and course_id = c.id;
  v_state := case
    when p.status = 'approved' then 'approved'
    when p.status = 'pending' then 'pending'
    when c.price_php = 0 then 'free'
    when not public.course_content_ready(c.id) then 'coming_soon'
    when not public.prereq_met(c.id) then 'locked'
    when not c.sales_open then 'closed'
    when p.status = 'rejected' then 'rejected'
    else 'open' end;
  return jsonb_build_object('state', v_state, 'course_id', c.id, 'price_php', c.price_php,
    'payment_code', private.payment_code(auth.uid(), c.id), 'purchase_id', p.id,
    'reject_reason', p.reject_reason, 'submitted_at', p.submitted_at);
end $$;
revoke all on function public.my_payment_info(text) from public, anon;
grant execute on function public.my_payment_info(text) to authenticated;

do $check$
declare
  v_access text;
  v_pay    text;
  v_bad    text;
begin
  select md5(prosrc) into v_access from pg_proc where oid = to_regprocedure('public.has_course_access(uuid)');
  select md5(prosrc) into v_pay    from pg_proc where oid = to_regprocedure('public.my_payment_info(text)');
  if v_access is distinct from '232a025051d4e000cf3b7701f24d86e3' or v_pay is distinct from '686ff9bd62a4c1bd16b7e967f2596819' then
    raise exception 'post-apply md5 check failed (access=%, pay=%). Transaction aborted, nothing kept.',
      coalesce(v_access, 'MISSING'), coalesce(v_pay, 'MISSING');
  end if;
  -- QA P3 (PR85 static review): also check the function config and grants, not only the bodies.
  select string_agg(f.sig, ', ') into v_bad
    from (values ('public.has_course_access(uuid)'), ('public.my_payment_info(text)')) f(sig)
    left join pg_proc p on p.oid = to_regprocedure(f.sig)
   where p.oid is null
      or not p.prosecdef
      or p.provolatile <> 's'
      or p.proconfig is distinct from array['search_path=public, pg_temp']::text[]
      or has_function_privilege('anon', p.oid, 'EXECUTE')
      or not has_function_privilege('authenticated', p.oid, 'EXECUTE');
  if v_bad is not null then
    raise exception 'post-apply config/grant check failed for % (want security definer, stable, search_path=public, pg_temp, execute for authenticated only). Transaction aborted.', v_bad;
  end if;
  raise notice 'Gold Reset is Linked only. Bodies match the LINKED md5s.';
end;
$check$;

commit;
