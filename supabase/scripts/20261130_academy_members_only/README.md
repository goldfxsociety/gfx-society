# Academy members only (ACCM-first gate)

Spec: GFX Design `accm-first-gate-spec.md` v2 §1. Today anyone (anon key) can read every published row of `public.lessons` and `public.levels` through the REST API, so an app-only gate would still leak lesson bodies. These scripts change only the SELECT policy and the anon grant on those two tables:

| | before (prod, read-only check 29 Nov 2026) | after |
|---|---|---|
| policy | `Published <t> are public`, SELECT, roles `{public}`, `(is_published = true)` | `Published <t> are members only`, SELECT, roles `{authenticated}`, `is_published and public.is_member()` |
| anon | SELECT granted | SELECT revoked |

`public.is_member()` = `my_membership() in ('active','grace')`, execute for authenticated only (md5 `5ed45ac2…`, unchanged). No new table, function or grant. `lesson_progress`, diagnostic tables and data are not touched. `course_complete` / `set_practice_done` (security definer, authenticated) are unaffected.

Known effect, by design: anon readers of lessons get 0 rows. The app PR in the same release drops the sitemap lessons loop and caches slug-guard misses. Between SQL and app deploy, the old app's public Academy pages show "not found" to non-Linked visitors; keep the window short.

**File only, not applied.** Applying it to production needs QA PASS plus Jarvis's go.

## Run order (after `20261130_gold_reset_linked_only`, then the app)

1. **`verify.sql`** (read-only). Expect `public.lessons` + `public.levels` `PUBLIC` (anon_select true, rls_on true) and `public.is_member()` `UNCHANGED`. Any `DRIFTED`: stop and send the output to the PR.
2. **`01_backup.sql`** (read-only). 2 policy rows + 2 acl rows. **Save the result** with the change record.
3. **`02_apply.sql`**: one transaction.
   - Success: NOTICE `public.lessons: BEFORE (public) confirmed. Applying.` (and levels), then `public.lessons + public.levels are members only …`.
   - Rerun: NOTICE `already members only (no-op).`
   - Aborts with `RAISE EXCEPTION`, nothing written, if a table has extra/other policies, the anon grant is out of step, or `is_member()` drifted.
4. **`verify.sql`** again: both tables `MEMBERS` (anon_select false), `is_member()` `UNCHANGED`.
5. **Deploy the app PR** (same release as the legal text changes).
6. **Only if needed: `03_revert.sql`.** Re-runnable. Recreates the exact `Published <t> are public` policies and the anon SELECT grant; aborts unless each table is `MEMBERS` (or already `PUBLIC`). Then `verify.sql` should match step 1 and `01_backup.sql` should match the saved result.

## Local test (offline)

`local-test.mjs` runs on in-memory PGlite only: migrations through Sprint 3, then a lessons/levels fixture with prod's policy and default grants. It checks anon reads 2 lessons before; apply twice; anon is denied, a consented non-Linked Explorer reads 0, Linked reads published rows only; revert twice restores `01_backup.sql` output byte for byte; re-apply matches; an extra policy makes apply and revert abort with nothing written.

```
npm i --no-save --prefix /tmp/pgl @electric-sql/pglite
PGLITE=/tmp/pgl/node_modules/@electric-sql/pglite/dist/index.js node supabase/scripts/20261130_academy_members_only/local-test.mjs
```
