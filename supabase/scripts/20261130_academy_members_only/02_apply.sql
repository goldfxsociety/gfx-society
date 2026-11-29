-- GFX ACCM-first gate (spec v2): the Academy is for Linked members only.
-- public.lessons + public.levels: replace the anon/public "is_published = true" SELECT policy with an
-- authenticated-only "is_published and public.is_member()" policy, and revoke SELECT from anon.
-- NOT APPLIED. Applying it to production needs QA PASS plus Jarvis's go.
-- No new table, function or grant. Only SELECT for anon is revoked (insert/update/delete stay blocked by RLS
-- as today: there is no write policy). Data, lesson_progress and diagnostic tables are not touched.
-- public.is_member() = my_membership() in ('active','grace'), execute for authenticated only (unchanged).
-- Idempotent. One transaction. Aborts with RAISE EXCEPTION (writes nothing) if either table is not in the
-- expected BEFORE or AFTER shape (extra policies, other quals, anon grant out of step), or is_member() drifted.
-- Expected effect (anon or non-Linked): 0 rows from lessons/levels. Linked: published rows as before.
-- Known side effect, by design: anon readers of lessons (old sitemap loop, old slug guard) get 0 rows.
-- The app PR in the same release removes the sitemap loop and caches slug-guard misses.

begin;

do $guard$
declare
  r record;
  v_member text;
begin
  select md5(prosrc) into v_member from pg_proc where oid = to_regprocedure('public.is_member()');
  if v_member is distinct from '5ed45ac2c2cbad48d29853c856fcf0d6'
     or has_function_privilege('anon', 'public.is_member()', 'execute')
     or not has_function_privilege('authenticated', 'public.is_member()', 'execute') then
    raise exception 'public.is_member() drifted (md5 %). Nothing written. Send this back to the PR.', coalesce(v_member, 'MISSING');
  end if;
  for r in
    select t.tbl,
           count(p.policyname) as n,
           bool_and(p.policyname = 'Published ' || t.tbl || ' are public' and p.permissive = 'PERMISSIVE' and p.cmd = 'SELECT'
                    and p.roles = '{public}'::name[] and p.qual = '(is_published = true)' and p.with_check is null) as is_public,
           bool_and(p.policyname = 'Published ' || t.tbl || ' are members only' and p.permissive = 'PERMISSIVE' and p.cmd = 'SELECT'
                    and p.roles = '{authenticated}'::name[] and replace(p.qual, 'public.', '') = '(is_published AND is_member())'
                    and p.with_check is null) as is_members,
           has_table_privilege('anon', 'public.' || t.tbl, 'select') as anon_sel
      from (values ('lessons'), ('levels')) t(tbl)
      left join pg_policies p on p.schemaname = 'public' and p.tablename = t.tbl
     group by t.tbl
  loop
    if r.n = 1 and r.is_public and r.anon_sel then
      raise notice 'public.%: BEFORE (public) confirmed. Applying.', r.tbl;
    elsif r.n = 1 and r.is_members and not r.anon_sel then
      raise notice 'public.%: already members only (no-op).', r.tbl;
    else
      raise exception 'public.% policies/grants are drifted or mixed (policies=%, anon select=%). Nothing written. Send verify.sql output to the PR.',
        r.tbl, r.n, r.anon_sel;
    end if;
  end loop;
end;
$guard$;

drop policy if exists "Published lessons are public" on public.lessons;
drop policy if exists "Published lessons are members only" on public.lessons;
create policy "Published lessons are members only" on public.lessons
  for select to authenticated using (is_published and public.is_member());
revoke select on public.lessons from anon;

drop policy if exists "Published levels are public" on public.levels;
drop policy if exists "Published levels are members only" on public.levels;
create policy "Published levels are members only" on public.levels
  for select to authenticated using (is_published and public.is_member());
revoke select on public.levels from anon;

do $check$
declare
  r record;
begin
  for r in
    select t.tbl, count(p.policyname) as n,
           bool_and(p.roles = '{authenticated}'::name[] and p.cmd = 'SELECT'
                    and replace(p.qual, 'public.', '') = '(is_published AND is_member())') as ok,
           has_table_privilege('anon', 'public.' || t.tbl, 'select') as anon_sel
      from (values ('lessons'), ('levels')) t(tbl)
      left join pg_policies p on p.schemaname = 'public' and p.tablename = t.tbl
     group by t.tbl
  loop
    if r.n <> 1 or not r.ok or r.anon_sel then
      raise exception 'post-apply check failed on public.% (policies=%, anon select=%). Transaction aborted, nothing kept.', r.tbl, r.n, r.anon_sel;
    end if;
  end loop;
  raise notice 'public.lessons + public.levels are members only (authenticated + is_member()); anon SELECT revoked.';
end;
$check$;

commit;
