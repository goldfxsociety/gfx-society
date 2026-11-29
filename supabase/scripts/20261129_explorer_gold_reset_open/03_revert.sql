-- Revert: restore has_course_access + my_payment_info to the applied Sprint 3 (join-v2-consented Explorer)
-- bodies, and drop private.email_confirmed. Does not change join_consented, explorer_course, Linked
-- activation, or any data. Re-runnable. One transaction.
-- Aborts unless the three bodies are in the AFTER state (so a later edit is never overwritten).
-- Expected AFTER / BEFORE md5s are the same as 02_apply.sql / 01_backup.sql.

begin;

do $guard$
declare
  v_access text;
  v_pay    text;
  v_email  text;
  after_access constant text := '342b92b973ac77bdc6e235dab5bc084d';
  after_pay    constant text := '2169f0c1d58cfeabce7a5aa48ec9ddd4';
  after_email  constant text := 'a04e3d5c44064d77f7c6754578975c5d';
  before_access constant text := 'ad720de873a6e60b731727796270d76c';
  before_pay    constant text := 'a47c4d5626326064ba71f0454bc2cdef';
begin
  select md5(prosrc) into v_access from pg_proc where oid = to_regprocedure('public.has_course_access(uuid)');
  select md5(prosrc) into v_pay    from pg_proc where oid = to_regprocedure('public.my_payment_info(text)');
  select md5(prosrc) into v_email  from pg_proc where oid = to_regprocedure('private.email_confirmed(uuid)');
  if v_access = before_access and v_pay = before_pay and v_email is null then
    raise notice 'already in the BEFORE state. Nothing changed.';
    return;
  end if;
  if v_access = after_access and v_pay = after_pay and v_email = after_email then
    raise notice 'AFTER state confirmed. Reverting.';
    return;
  end if;
  raise exception 'has_course_access / my_payment_info / email_confirmed are drifted or mixed (access=%, pay=%, email_confirmed=%). Nothing written.',
    coalesce(v_access, 'MISSING'), coalesce(v_pay, 'MISSING'), coalesce(v_email, 'MISSING');
end;
$guard$;

-- Only rewrite when not already BEFORE. The guard returned in both BEFORE (already done) and AFTER
-- (proceed). CREATE OR REPLACE of the live Sprint 3 bodies is safe in both cases; DROP is guarded below.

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
revoke all on function public.has_course_access(uuid) from public, anon;
grant execute on function public.has_course_access(uuid) to authenticated;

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
revoke all on function public.my_payment_info(text) from public, anon;
grant execute on function public.my_payment_info(text) to authenticated;

drop function if exists private.email_confirmed(uuid);

do $check$
declare
  v_access text;
  v_pay    text;
  before_access constant text := 'ad720de873a6e60b731727796270d76c';
  before_pay    constant text := 'a47c4d5626326064ba71f0454bc2cdef';
begin
  select md5(prosrc) into v_access from pg_proc where oid = to_regprocedure('public.has_course_access(uuid)');
  select md5(prosrc) into v_pay    from pg_proc where oid = to_regprocedure('public.my_payment_info(text)');
  if v_access is distinct from before_access or v_pay is distinct from before_pay
     or to_regprocedure('private.email_confirmed(uuid)') is not null then
    raise exception 'post-revert md5 check failed (access=%, pay=%, email_confirmed still present=%). Transaction aborted.',
      coalesce(v_access, 'MISSING'), coalesce(v_pay, 'MISSING'),
      (to_regprocedure('private.email_confirmed(uuid)') is not null);
  end if;
  raise notice 'Restored Sprint 3 has_course_access + my_payment_info; dropped private.email_confirmed.';
end;
$check$;

commit;
