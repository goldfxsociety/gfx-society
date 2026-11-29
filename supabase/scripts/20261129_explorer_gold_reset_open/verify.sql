-- Read-only. Before / after / after-revert check for Gold Reset open to confirmed Explorers.
-- BEFORE (current prod, after 20261115120000_explorer_linked_tiers): every row state in
--   (BEFORE for has_course_access + my_payment_info, MISSING for email_confirmed,
--    UNCHANGED for join_consented + explorer_course), grants_ok true.
-- AFTER apply: has_course_access + my_payment_info + email_confirmed are AFTER; the other two UNCHANGED.
-- AFTER revert: same as BEFORE.
-- Pinned md5(prosrc) values are taken from the repo bodies (applied Sprint 3 migration, and 02_apply.sql).
with want(fn, before_md5, after_md5) as (
  values
    ('public.has_course_access(uuid)', 'ad720de873a6e60b731727796270d76c', '342b92b973ac77bdc6e235dab5bc084d'),
    ('public.my_payment_info(text)',    'a47c4d5626326064ba71f0454bc2cdef', '2169f0c1d58cfeabce7a5aa48ec9ddd4'),
    ('private.email_confirmed(uuid)',  null,                               'a04e3d5c44064d77f7c6754578975c5d'),
    ('private.join_consented(uuid)',   '893c51d190d1afde63526ec1f650abd6', '893c51d190d1afde63526ec1f650abd6'),
    ('private.explorer_course(uuid)',  'c5f8353df7bdbccab009660603785d0c', 'c5f8353df7bdbccab009660603785d0c')
), got as (
  select w.fn, w.before_md5, w.after_md5, p.prosrc is not null as present, md5(p.prosrc) as body_md5,
         case
           when p.oid is null then 'MISSING'
           when w.before_md5 is not null and w.before_md5 = w.after_md5 and md5(p.prosrc) = w.after_md5 then 'UNCHANGED'
           when md5(p.prosrc) = w.after_md5 then 'AFTER'
           when w.before_md5 is not null and md5(p.prosrc) = w.before_md5 then 'BEFORE'
           else 'DRIFTED'
         end as state
    from want w
    left join pg_proc p on p.oid = to_regprocedure(w.fn)
)
select g.fn, g.state, g.present, g.body_md5,
       -- has_course_access / my_payment_info: execute for authenticated only (unchanged).
       -- private helpers: no grants to public, anon, or authenticated (new or existing).
       case
         when g.fn like 'public.%' then
           has_function_privilege('authenticated', g.fn, 'execute')
           and not has_function_privilege('anon', g.fn, 'execute')
         when g.present then
           not has_function_privilege('anon', g.fn, 'execute')
           and not has_function_privilege('authenticated', g.fn, 'execute')
         else true
       end as grants_ok
  from got g
 order by g.fn;
