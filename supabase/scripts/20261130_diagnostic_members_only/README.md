# Diagnostic members only (answer-key exposure)

Today any signed-in user (Explorer included) can insert a `diagnostic_sessions` row, mark it `completed`, and call `get_diagnostic_results` to read `correct_index` and `explanation` for every published diagnostic question. `submit_diagnostic_answer` also returns right/wrong. These scripts close that gap by limiting session INSERT/UPDATE, `get_diagnostic_results`, and `submit_diagnostic_answer` to Linked members (`public.is_member()`).

| | before (prod, read-only check 29 Nov 2026) | after |
|---|---|---|
| `diagnostic_sessions` INSERT/UPDATE policies | own row (`auth.uid() = user_id`) | own row **and** `is_member()` |
| `diagnostic_sessions` SELECT policy | own row | unchanged (Explorers keep existing rows) |
| `submit_diagnostic_answer` | any owner of the session | owner **and** `is_member()`; else raises `not a member` |
| `get_diagnostic_results` | any owner of a completed session (returns `correct_index` + `explanation`) | same, plus `is_member()`; else raises `not a member` |
| `skip_diagnostic_question` | owner of the session | **unchanged** (does not return answers) |
| `diagnostic_questions` column SELECT | public columns only; no `correct_index` / `explanation` for anon or authenticated | **unchanged** |

`public.is_member()` = `my_membership() in ('active','grace')`, execute for authenticated only (md5 `5ed45ac2…`, unchanged). No new table, function or grant. Unrelated tables are not touched.

Residual, by design (minimal scope): `skip_diagnostic_question` still writes a skip row for the owner of an existing session, including a pre-existing Explorer session. It does not return the answer key. New Explorer sessions cannot be created after apply.

**File only, not applied.** Applying it to production needs QA PASS plus Jarvis's go. Read-only `verify.sql` / `01_backup.sql` are the only scripts that may be run on prod before that go.

**Ships with [PR #85](https://github.com/goldfxsociety/gfx-society/pull/85) (`accm-first-gate`), first or in the same window. Apply this SQL first** (or in the same window, this SQL before the PR #85 SQL and the app) so the answer-key path is closed before the ACCM-first gate goes live or is linked from the FB bio. The two PRs do not touch the same objects.

## Run order (this SQL first, then PR #85 SQL, then the app)

1. **`verify.sql`** (read-only). Expect `diagnostic_sessions`, `submit_diagnostic_answer` and `get_diagnostic_results` = `OPEN`; `skip_diagnostic_question`, `is_member()` and `diagnostic_questions` = `UNCHANGED`. Any `DRIFTED`: stop and send the output to the PR.
2. **`01_backup.sql`** (read-only). Session policies, function md5/config/grants, questions column SELECT, table ACLs. **Save the result** with the change record.
3. **`02_apply.sql`**: one transaction.
   - Success: NOTICE `BEFORE (open to any signed-in user) confirmed. Applying.`, then `… are members only (is_member()).`
   - Rerun: NOTICE `already members only (no-op).`
   - Aborts with `RAISE EXCEPTION`, nothing written, if policies, function bodies, config, grants, `is_member()`, skip, or questions column SELECT are drifted or mixed.
4. **`verify.sql`** again: the three changed objects = `MEMBERS`; the three unchanged objects still `UNCHANGED`.
5. **Then PR #85 SQL** (`20261130_gold_reset_linked_only`, then `20261130_academy_members_only`) and **deploy the app PR** in the same window.
6. **Only if needed: `03_revert.sql`.** Re-runnable. Restores the exact BEFORE policies and the previous function bodies, config and grants; aborts unless the objects are `MEMBERS` (or already `OPEN`). Then `verify.sql` should match step 1 and `01_backup.sql` should match the saved result. Revert the app (or PR #85) only as needed; this revert does not undo PR #85.

## Local test (offline)

`local-test.mjs` runs on in-memory PGlite only: diagnostic migrations (plus column grants), membership migrations through Explorer/Linked tiers, then this set. It checks an Explorer can start a session, be graded, complete it and read `correct_index` before; apply twice; Explorer insert is denied, updates write 0 rows, submit/results raise `not a member`, Linked still has the full path, anon question access is unchanged (no answer columns); revert twice restores `01_backup.sql` output byte for byte; re-apply matches; an extra policy makes apply and revert abort with nothing written.

```
npm i --no-save --prefix /tmp/pgl @electric-sql/pglite
PGLITE=/tmp/pgl/node_modules/@electric-sql/pglite/dist/index.js node supabase/scripts/20261130_diagnostic_members_only/local-test.mjs
```
