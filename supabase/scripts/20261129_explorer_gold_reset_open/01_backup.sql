-- Read-only. Gold Reset open to confirmed Explorers: backup of the functions this change replaces.
-- Expect 4 rows before apply (email_confirmed is not there yet): has_course_access, my_payment_info,
-- join_consented, explorer_course. After apply, 5 rows (email_confirmed added).
-- Save the result (fn, body_md5, def) with the change record. No emails, no hashes of user data.
-- Expected BEFORE body_md5 (from the applied 20261115120000_explorer_linked_tiers.sql bodies):
--   public.has_course_access(uuid)  ad720de873a6e60b731727796270d76c
--   public.my_payment_info(text)    a47c4d5626326064ba71f0454bc2cdef
--   private.join_consented(uuid)    893c51d190d1afde63526ec1f650abd6
--   private.explorer_course(uuid)   c5f8353df7bdbccab009660603785d0c
select p.oid::regprocedure as fn,
       md5(p.prosrc) as body_md5,
       pg_get_functiondef(p.oid) as def
  from pg_proc p
 where p.oid in (
        to_regprocedure('public.has_course_access(uuid)'),
        to_regprocedure('public.my_payment_info(text)'),
        to_regprocedure('private.join_consented(uuid)'),
        to_regprocedure('private.explorer_course(uuid)'),
        to_regprocedure('private.email_confirmed(uuid)'))
 order by 1;
