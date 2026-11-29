# Gold Reset Linked only (ACCM-first gate)

Spec: GFX Design `accm-first-gate-spec.md` v2 §1 (Ben D1/D3). Gold Reset, like the rest of the Academy, is for Linked members (`my_membership()` in `active`/`grace`). These scripts remove the Explorer branch from `public.has_course_access` and `public.my_payment_info`. Paid courses, the S8 delisted-owner path, Linked activation and all grants are unchanged. No table, policy or new grant. Explorer progress rows are not touched (they come back when the Explorer is Linked).

It closes the Explorer branch from **either** start state, so it does not matter whether `20261129_explorer_gold_reset_open` was applied:

| state | has_course_access | my_payment_info | notes |
|---|---|---|---|
| `S3` | `ad720de8…` | `a47c4d56…` | Sprint 3 (join-v2-consented Explorer branch) |
| `OPEN` | `342b92b9…` | `2169f0c1…` | 20261129 applied (prod, read-only check 29 Nov 2026) |
| `LINKED` | `232a0250…` | `686ff9bd…` | this script applied |

`private.email_confirmed` (from 20261129) is left in place, unused and with all privileges revoked, so `03_revert.sql` knows which bodies to restore. This set never runs or depends on `20261129_explorer_gold_reset_open/03_revert.sql`.

**File only, not applied.** Applying it to production needs QA PASS plus Jarvis's go.

## Run order (with `20261130_academy_members_only`, SQL first, then the app)

1. **`verify.sql`** (read-only). Expect `has_course_access` + `my_payment_info` both `OPEN` (or both `S3`), `email_confirmed` `PRESENT` (or `MISSING` with S3), `join_consented` + `explorer_course` `UNCHANGED`, all `grants_ok = true`. Any `DRIFTED` or false: stop and send the output to the PR.
2. **`01_backup.sql`** (read-only). 5 rows on prod. **Save the result** with the change record.
3. **`02_apply.sql`**: one transaction.
   - Success: NOTICE `OPEN state (20261129 applied) confirmed. Applying.` (or `S3 state …`), then `Gold Reset is Linked only. Bodies match the LINKED md5s.`
   - Rerun: NOTICE `already Linked only. Replacing with the same bodies (no-op).`
   - Aborts with `RAISE EXCEPTION`, nothing written, on drifted or mixed bodies.
   - Post-check (apply and revert): bodies by md5, plus both functions `security definer`, `stable`, `search_path=public, pg_temp`, execute for `authenticated` and not for `anon` (incl. via PUBLIC or a role). Any miss aborts the transaction. Prod matched this on 29 Nov 2026 (read-only check).
4. **`verify.sql`** again: both functions `LINKED`, `email_confirmed` unchanged (`PRESENT`), the rest `UNCHANGED`, `grants_ok = true`.
5. Then the other script set, then **deploy the app PR**.
6. **Only if needed: `03_revert.sql`.** Re-runnable. Restores the OPEN bodies if `email_confirmed` exists, else the S3 bodies, byte for byte. Aborts unless the bodies are `LINKED` (or already restored). Revert the app first (or with the SQL). Then `verify.sql` should match step 1.

## Local test (offline)

`local-test.mjs` runs on in-memory PGlite only. It applies the live migrations through Sprint 3, then runs this set from both start states (S3, and OPEN via 20261129's `02_apply.sql`): apply twice; Explorers (consented or not) get `not_member` and 0 Gold Reset lessons; Linked users unchanged (Gold Reset `free`, bought paid course `approved`, unpaid `closed`); an Explorer's Gold Reset progress rows are kept; revert twice restores `pg_get_functiondef` + ACLs byte for byte; drift makes apply and revert abort with nothing written; an execute grant reaching anon makes both post-checks abort.

```
npm i --no-save --prefix /tmp/pgl @electric-sql/pglite
PGLITE=/tmp/pgl/node_modules/@electric-sql/pglite/dist/index.js node supabase/scripts/20261130_gold_reset_linked_only/local-test.mjs
```
