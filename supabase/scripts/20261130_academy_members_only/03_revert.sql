-- Revert "Academy members only": restore the exact BEFORE policies and the anon SELECT grant on
-- public.lessons + public.levels (names, roles {public}, qual (is_published = true), as saved by 01_backup.sql).
-- Re-runnable. One transaction. Aborts unless each table is in the AFTER shape (or already BEFORE),
-- so a later policy edit is never overwritten.

begin;

do $guard$
declare
  r record;
begin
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
    if r.n = 1 and r.is_members and not r.anon_sel then
      raise notice 'public.%: AFTER (members only) confirmed. Reverting.', r.tbl;
    elsif r.n = 1 and r.is_public and r.anon_sel then
      raise notice 'public.%: already public (BEFORE). Nothing to change.', r.tbl;
    else
      raise exception 'public.% policies/grants are drifted or mixed (policies=%, anon select=%). Nothing written.', r.tbl, r.n, r.anon_sel;
    end if;
  end loop;
end;
$guard$;

drop policy if exists "Published lessons are members only" on public.lessons;
drop policy if exists "Published lessons are public" on public.lessons;
create policy "Published lessons are public" on public.lessons
  for select using (is_published = true);
grant select on public.lessons to anon;

drop policy if exists "Published levels are members only" on public.levels;
drop policy if exists "Published levels are public" on public.levels;
create policy "Published levels are public" on public.levels
  for select using (is_published = true);
grant select on public.levels to anon;

do $check$
declare
  r record;
begin
  for r in
    select t.tbl, count(p.policyname) as n,
           bool_and(p.policyname = 'Published ' || t.tbl || ' are public' and p.roles = '{public}'::name[]
                    and p.cmd = 'SELECT' and p.qual = '(is_published = true)') as ok,
           has_table_privilege('anon', 'public.' || t.tbl, 'select') as anon_sel
      from (values ('lessons'), ('levels')) t(tbl)
      left join pg_policies p on p.schemaname = 'public' and p.tablename = t.tbl
     group by t.tbl
  loop
    if r.n <> 1 or not r.ok or not r.anon_sel then
      raise exception 'post-revert check failed on public.% (policies=%, anon select=%). Transaction aborted.', r.tbl, r.n, r.anon_sel;
    end if;
  end loop;
  raise notice 'Restored "Published lessons are public" + "Published levels are public" and anon SELECT.';
end;
$check$;

commit;
