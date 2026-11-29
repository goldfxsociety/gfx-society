-- Read-only. "Gold Reset Linked only": backup of the function definitions this change replaces.
-- Expect 5 rows on prod (20261129 applied, so private.email_confirmed exists), 4 rows on a Sprint 3 database.
-- Save the result (fn, body_md5, def) with the change record. No user data.
-- Known body_md5 values:
--   public.has_course_access(uuid)  S3 ad720de873a6e60b731727796270d76c  OPEN 342b92b973ac77bdc6e235dab5bc084d  LINKED 232a025051d4e000cf3b7701f24d86e3
--   public.my_payment_info(text)    S3 a47c4d5626326064ba71f0454bc2cdef  OPEN 2169f0c1d58cfeabce7a5aa48ec9ddd4  LINKED 686ff9bd62a4c1bd16b7e967f2596819
--   private.email_confirmed(uuid)   a04e3d5c44064d77f7c6754578975c5d (20261129; left untouched here)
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
