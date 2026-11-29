# Gold Reset open to confirmed Explorers

QA prod finding (29 Nov 2026): Gold Reset is advertised as "Libre" for Explorer, but Module 1 stayed locked and every CTA went to `/system/join` because the DB (and the app gate) required join-v2 consent — the ACCM-link step — before treating Gold Reset as free.

These scripts change only the Gold Reset Explorer branch of `public.has_course_access` and `public.my_payment_info`. A signed-in user with a confirmed Academy email can open Gold Reset without join-v2 consent and without an ACCM link. Paid courses, the S8 delisted-owner path, `private.join_consented`, and member activation are unchanged. No table, RLS policy, or new public grant is added. `private.email_confirmed(uuid)` is a private helper with all privileges revoked.

**File only, not applied.** Applying it to production needs QA PASS plus Jarvis's go. **Ship order: apply these scripts first, then deploy the app PR.** If the SQL lands first, the course page can show Gold Reset lessons while the old proxy still sends lesson URLs to the join door, until the app is deployed. If the app lands first, lesson URLs pass the proxy but RLS still hides the body until the SQL is applied.

## Run order

1. **`verify.sql`** (read-only): the "before" check.
   - `public.has_course_access(uuid)` and `public.my_payment_info(text)`: `state = BEFORE`, `grants_ok = true`.
   - `private.email_confirmed(uuid)`: `state = MISSING`, `grants_ok = true`.
   - `private.join_consented(uuid)` and `private.explorer_course(uuid)`: `state = UNCHANGED`, `grants_ok = true`.
   - If any row is `DRIFTED` or `grants_ok` is false, stop and send the output back to the PR.
2. **`01_backup.sql`** (read-only): current function definitions and `md5(prosrc)`.
   - Expect 4 rows (no `email_confirmed` yet). The BEFORE md5s are listed in the file header.
   - **Save the result** with the change record.
3. **`02_apply.sql`**: one transaction.
   - **Success:** NOTICE `Gold Reset Explorer branch now uses email_confirmed. Bodies match the AFTER md5s.`
   - **Rerun:** NOTICE `already in the AFTER state. Replacing with the same bodies (no-op).` Then the same success NOTICE. Nothing meaningful changes.
   - **Aborts** with `RAISE EXCEPTION` and writes nothing when the live bodies are drifted or mixed, or when `private.join_consented` has changed.
4. **`verify.sql`** again: the "after" check.
   - `has_course_access`, `my_payment_info`, `email_confirmed`: `state = AFTER`, `grants_ok = true`.
   - `join_consented`, `explorer_course`: `state = UNCHANGED`, `grants_ok = true`.
5. **Then deploy the app PR.**
6. **Only if needed: `03_revert.sql`.** Re-runnable. Restores the exact Sprint 3 bodies (Gold Reset again requires join-v2 consent) and drops `private.email_confirmed`.
   - **Success:** NOTICE `Restored Sprint 3 has_course_access + my_payment_info; dropped private.email_confirmed.`
   - **Rerun:** NOTICE `already in the BEFORE state. Nothing changed.` (the restore statements still run with the same text).
   - **Aborts** unless the three bodies are AFTER or already BEFORE, so a later edit is never overwritten.
   - Revert the app first (or with the SQL): the reverted DB again hides Gold Reset from never-consented Explorers.
   - Then `verify.sql` should match step 1.

Pinned values are `md5(prosrc)`. BEFORE comes from the applied `20261115120000_explorer_linked_tiers.sql` bodies. AFTER is computed from `02_apply.sql` and re-checked after the replace.

## Local test (offline)

`local-test.mjs` runs on in-memory PGlite, never a hosted DB. It applies the live migrations through Sprint 3, then this script set.

It checks:

- BEFORE: a consented Explorer can read Gold Reset; a confirmed Explorer without consent cannot; paid courses stay closed to both; an unconfirmed email cannot.
- apply + rerun; AFTER: both confirmed Explorers can read Gold Reset and `my_payment_info` is `free`; unconfirmed still cannot; paid courses still `not_member` for Explorers; never-consented Explorers are still `my_membership() = none` (no silent link).
- byte-for-byte revert, including a rerun, and that drifted bodies abort with 0 function changes.

```
npm i --no-save --prefix /tmp/pgl @electric-sql/pglite
PGLITE=/tmp/pgl/node_modules/@electric-sql/pglite/dist/index.js node supabase/scripts/20261129_explorer_gold_reset_open/local-test.mjs
```
