-- Revert "Gold Reset Linked only": restore the bodies that were live before 02_apply.sql, byte for byte.
--   private.email_confirmed present (20261129 was applied, prod) -> OPEN bodies (342b92b973ac77bdc6e235dab5bc084d / 2169f0c1d58cfeabce7a5aa48ec9ddd4)
--   private.email_confirmed missing                               -> S3 bodies   (ad720de873a6e60b731727796270d76c / a47c4d5626326064ba71f0454bc2cdef)
-- Self-contained: does not run or depend on 20261129's 03_revert.sql. Re-runnable. One transaction.
-- Aborts unless the bodies are LINKED (or already back in the matching OPEN / S3 state), so a later edit is never overwritten.
-- Revert the app first (or with the SQL): the reverted DB lets Explorers read Gold Reset again.

begin;

do $revert$
declare
  v_access text;
  v_pay    text;
  v_email  text;
begin
  select md5(prosrc) into v_access from pg_proc where oid = to_regprocedure('public.has_course_access(uuid)');
  select md5(prosrc) into v_pay    from pg_proc where oid = to_regprocedure('public.my_payment_info(text)');
  select md5(prosrc) into v_email  from pg_proc where oid = to_regprocedure('private.email_confirmed(uuid)');
  if v_email is not null and v_email <> 'a04e3d5c44064d77f7c6754578975c5d' then
    raise exception 'private.email_confirmed drifted (%). Nothing written.', v_email;
  end if;
  if (v_email is not null and v_access = '342b92b973ac77bdc6e235dab5bc084d' and v_pay = '2169f0c1d58cfeabce7a5aa48ec9ddd4')
     or (v_email is null and v_access = 'ad720de873a6e60b731727796270d76c' and v_pay = 'a47c4d5626326064ba71f0454bc2cdef') then
    raise notice 'already reverted (%). Nothing changed.', case when v_email is null then 'S3' else 'OPEN' end;
    return;
  end if;
  if v_access is distinct from '232a025051d4e000cf3b7701f24d86e3' or v_pay is distinct from '686ff9bd62a4c1bd16b7e967f2596819' then
    raise exception 'has_course_access / my_payment_info are drifted or mixed (access=%, pay=%, email_confirmed=%). Nothing written.',
      coalesce(v_access, 'MISSING'), coalesce(v_pay, 'MISSING'), coalesce(v_email, 'MISSING');
  end if;
  if v_email is not null then
    execute $ra$
create or replace function public.has_course_access(p_course_id uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select auth.uid() is not null and (
    private.owns_open_course(auth.uid(), p_course_id)
    or (public.is_member() and public.prereq_met(p_course_id) and exists (
      select 1 from public.training_courses c
      where c.id = p_course_id and c.status = 'open'
        and (c.price_php = 0 or exists (
          select 1 from public.course_purchases p
          where p.user_id = auth.uid() and p.course_id = c.id and p.status = 'approved'))))
    -- Gold Reset is free for a confirmed Explorer (no join-v2 / ACCM link required).
    or (private.explorer_course(p_course_id) and private.email_confirmed(auth.uid())));
$$;
$ra$;
    execute $rp$
create or replace function public.my_payment_info(p_course_slug text)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare c public.training_courses; p public.course_purchases; v_state text;
begin
  if auth.uid() is null then return jsonb_build_object('state', 'not_member'); end if;
  select * into c from public.training_courses where slug = p_course_slug and status = 'open';
  -- S8: a delisted owner still sees 'approved' for a bought course; everything else needs membership.
  -- A confirmed Explorer also gets Gold Reset (no join-v2 / ACCM link required).
  if not public.is_member() and not (c.id is not null and (private.owns_open_course(auth.uid(), c.id)
                                       or (private.explorer_course(c.id) and private.email_confirmed(auth.uid())))) then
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
$rp$;
  else
    execute $sa$
create or replace function public.has_course_access(p_course_id uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select auth.uid() is not null and (
    private.owns_open_course(auth.uid(), p_course_id)
    or (public.is_member() and public.prereq_met(p_course_id) and exists (
      select 1 from public.training_courses c
      where c.id = p_course_id and c.status = 'open'
        and (c.price_php = 0 or exists (
          select 1 from public.course_purchases p
          where p.user_id = auth.uid() and p.course_id = c.id and p.status = 'approved'))))
    -- Sprint 3: Gold Reset (lessons + its videos) is free for a confirmed, join-v2-consented Explorer.
    or (private.explorer_course(p_course_id) and private.join_consented(auth.uid())));
$$;
$sa$;
    execute $sp$
create or replace function public.my_payment_info(p_course_slug text)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare c public.training_courses; p public.course_purchases; v_state text;
begin
  if auth.uid() is null then return jsonb_build_object('state', 'not_member'); end if;
  select * into c from public.training_courses where slug = p_course_slug and status = 'open';
  -- S8: a delisted owner still sees 'approved' for a bought course; everything else needs membership.
  -- Sprint 3: a consented Explorer also gets Gold Reset.
  if not public.is_member() and not (c.id is not null and (private.owns_open_course(auth.uid(), c.id)
                                       or (private.explorer_course(c.id) and private.join_consented(auth.uid())))) then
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
$sp$;
  end if;
  raise notice 'LINKED state confirmed. Restoring % bodies.', case when v_email is null then 'S3' else 'OPEN' end;
end;
$revert$;

revoke all on function public.has_course_access(uuid) from public, anon;
grant execute on function public.has_course_access(uuid) to authenticated;
revoke all on function public.my_payment_info(text) from public, anon;
grant execute on function public.my_payment_info(text) to authenticated;

do $check$
declare
  v_access text;
  v_pay    text;
  v_email  text;
  v_bad    text;
begin
  select md5(prosrc) into v_access from pg_proc where oid = to_regprocedure('public.has_course_access(uuid)');
  select md5(prosrc) into v_pay    from pg_proc where oid = to_regprocedure('public.my_payment_info(text)');
  select md5(prosrc) into v_email  from pg_proc where oid = to_regprocedure('private.email_confirmed(uuid)');
  if not ((v_email is not null and v_access = '342b92b973ac77bdc6e235dab5bc084d' and v_pay = '2169f0c1d58cfeabce7a5aa48ec9ddd4')
          or (v_email is null and v_access = 'ad720de873a6e60b731727796270d76c' and v_pay = 'a47c4d5626326064ba71f0454bc2cdef')) then
    raise exception 'post-revert md5 check failed (access=%, pay=%, email_confirmed=%). Transaction aborted.',
      coalesce(v_access, 'MISSING'), coalesce(v_pay, 'MISSING'), coalesce(v_email, 'MISSING');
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
    raise exception 'post-revert config/grant check failed for % (want security definer, stable, search_path=public, pg_temp, execute for authenticated only). Transaction aborted.', v_bad;
  end if;
  raise notice 'Restored % has_course_access + my_payment_info.', case when v_email is null then 'S3' else 'OPEN' end;
end;
$check$;

commit;
