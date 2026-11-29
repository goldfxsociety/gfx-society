-- Read-only. Before / after / after-revert check for "Gold Reset Linked only" (ACCM-first gate spec v2).
-- has_course_access + my_payment_info states:
--   S3     = Sprint 3 bodies (20261115120000_explorer_linked_tiers): Explorer branch needs join-v2 consent.
--   OPEN   = 20261129_explorer_gold_reset_open applied: Explorer branch needs only a confirmed email. (prod on 29 Nov 2026)
--   LINKED = this script applied: no Explorer branch at all.
--   DRIFTED = anything else -> stop.
-- BEFORE: both rows S3 or both OPEN (same state on both rows). AFTER apply: both LINKED.
-- AFTER revert: back to the BEFORE state (OPEN if private.email_confirmed exists, else S3).
-- private.email_confirmed is left in place by this script (unused, all privileges revoked): PRESENT or MISSING, never changed.
with want(fn, s3_md5, open_md5, linked_md5) as (
  values
    ('public.has_course_access(uuid)', 'ad720de873a6e60b731727796270d76c', '342b92b973ac77bdc6e235dab5bc084d', '232a025051d4e000cf3b7701f24d86e3'),
    ('public.my_payment_info(text)',    'a47c4d5626326064ba71f0454bc2cdef', '2169f0c1d58cfeabce7a5aa48ec9ddd4', '686ff9bd62a4c1bd16b7e967f2596819'),
    ('private.email_confirmed(uuid)',  null, 'a04e3d5c44064d77f7c6754578975c5d', null),
    ('private.join_consented(uuid)',   '893c51d190d1afde63526ec1f650abd6', '893c51d190d1afde63526ec1f650abd6', null),
    ('private.explorer_course(uuid)',  'c5f8353df7bdbccab009660603785d0c', 'c5f8353df7bdbccab009660603785d0c', null)
), got as (
  select w.fn, p.oid is not null as present, md5(p.prosrc) as body_md5,
         case
           when p.oid is null then 'MISSING'
           when w.fn = 'private.email_confirmed(uuid)' then case when md5(p.prosrc) = w.open_md5 then 'PRESENT' else 'DRIFTED' end
           when w.linked_md5 is null then case when md5(p.prosrc) = w.s3_md5 then 'UNCHANGED' else 'DRIFTED' end
           when md5(p.prosrc) = w.linked_md5 then 'LINKED'
           when md5(p.prosrc) = w.open_md5 then 'OPEN'
           when md5(p.prosrc) = w.s3_md5 then 'S3'
           else 'DRIFTED'
         end as state
    from want w
    left join pg_proc p on p.oid = to_regprocedure(w.fn)
)
select g.fn, g.state, g.present, g.body_md5,
       -- public functions: execute for authenticated only (unchanged). private helpers: no grants.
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
