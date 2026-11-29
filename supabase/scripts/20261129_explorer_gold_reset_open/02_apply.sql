-- GFX: Gold Reset is free for a confirmed Explorer. No join-v2 consent / ACCM link required.
-- NOT APPLIED. Applying it to production needs QA PASS plus Jarvis's go.
-- Idempotent. One transaction. Does not change Linked / paid-course rules, private.join_consented,
-- activation, or any grants on existing public functions (same execute-to-authenticated only).
--
-- What this changes
--   1. New private.email_confirmed(uuid): confirmed Academy email (non-blank). All privileges revoked.
--   2. public.has_course_access and public.my_payment_info: the Gold Reset Explorer branch calls
--      private.email_confirmed instead of private.join_consented. Paid courses and the S8 owner
--      path are unchanged.
-- Re-run: if the three bodies are already AFTER, it still replaces them with the same text (no-op)
-- and raises a NOTICE. Aborts with RAISE EXCEPTION (writes nothing) if any body is drifted or mixed.
--
-- Expected AFTER body_md5 (md5(prosrc)):
--   private.email_confirmed(uuid)   a04e3d5c44064d77f7c6754578975c5d
--   public.has_course_access(uuid)  342b92b973ac77bdc6e235dab5bc084d
--   public.my_payment_info(text)    2169f0c1d58cfeabce7a5aa48ec9ddd4

begin;

do $guard$
declare
  v_access text;
  v_pay    text;
  v_email  text;
  v_join   text;
  before_access constant text := 'ad720de873a6e60b731727796270d76c';
  after_access  constant text := '342b92b973ac77bdc6e235dab5bc084d';
  before_pay    constant text := 'a47c4d5626326064ba71f0454bc2cdef';
  after_pay     constant text := '2169f0c1d58cfeabce7a5aa48ec9ddd4';
  after_email   constant text := 'a04e3d5c44064d77f7c6754578975c5d';
  join_md5      constant text := '893c51d190d1afde63526ec1f650abd6';
begin
  select md5(prosrc) into v_access from pg_proc where oid = to_regprocedure('public.has_course_access(uuid)');
  select md5(prosrc) into v_pay    from pg_proc where oid = to_regprocedure('public.my_payment_info(text)');
  select md5(prosrc) into v_email  from pg_proc where oid = to_regprocedure('private.email_confirmed(uuid)');
  select md5(prosrc) into v_join   from pg_proc where oid = to_regprocedure('private.join_consented(uuid)');
  if v_join is distinct from join_md5 then
    raise exception 'private.join_consented drifted (got %, expected %). Stop and send this back to the PR.', v_join, join_md5;
  end if;
  if v_access = after_access and v_pay = after_pay and v_email = after_email then
    raise notice 'already in the AFTER state. Replacing with the same bodies (no-op).';
    return;
  end if;
  if v_access = before_access and v_pay = before_pay and v_email is null then
    raise notice 'BEFORE state confirmed. Applying.';
    return;
  end if;
  raise exception 'has_course_access / my_payment_info / email_confirmed are drifted or mixed (access=%, pay=%, email_confirmed=%). Nothing written. Send this back to the PR.',
    coalesce(v_access, 'MISSING'), coalesce(v_pay, 'MISSING'), coalesce(v_email, 'MISSING');
end;
$guard$;

create or replace function private.email_confirmed(p_uid uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select p_uid is not null
     and exists (select 1 from auth.users u
                  where u.id = p_uid and u.email_confirmed_at is not null and coalesce(btrim(u.email), '') <> '');
$$;
revoke all on function private.email_confirmed(uuid) from public, anon, authenticated;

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
revoke all on function public.has_course_access(uuid) from public, anon;
grant execute on function public.has_course_access(uuid) to authenticated;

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
revoke all on function public.my_payment_info(text) from public, anon;
grant execute on function public.my_payment_info(text) to authenticated;

do $check$
declare
  v_access text;
  v_pay    text;
  v_email  text;
  after_access constant text := '342b92b973ac77bdc6e235dab5bc084d';
  after_pay    constant text := '2169f0c1d58cfeabce7a5aa48ec9ddd4';
  after_email  constant text := 'a04e3d5c44064d77f7c6754578975c5d';
begin
  select md5(prosrc) into v_access from pg_proc where oid = to_regprocedure('public.has_course_access(uuid)');
  select md5(prosrc) into v_pay    from pg_proc where oid = to_regprocedure('public.my_payment_info(text)');
  select md5(prosrc) into v_email  from pg_proc where oid = to_regprocedure('private.email_confirmed(uuid)');
  if v_access is distinct from after_access or v_pay is distinct from after_pay or v_email is distinct from after_email then
    raise exception 'post-apply md5 check failed (access=%, pay=%, email_confirmed=%). Transaction aborted, nothing kept.',
      coalesce(v_access, 'MISSING'), coalesce(v_pay, 'MISSING'), coalesce(v_email, 'MISSING');
  end if;
  raise notice 'Gold Reset Explorer branch now uses email_confirmed. Bodies match the AFTER md5s.';
end;
$check$;

commit;
