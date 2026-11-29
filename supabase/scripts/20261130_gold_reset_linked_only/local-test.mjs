// PGlite checks for 20261130_gold_reset_linked_only (ACCM-first gate: Gold Reset Linked only).
// Applies live migrations through Sprint 3, then this script set from BOTH start states (S3, and 20261129 OPEN = prod).
// Local only; never points at a Supabase project. Fake emails only (example.test).
// Run: PGLITE=/tmp/pgl/node_modules/@electric-sql/pglite/dist/index.js node supabase/scripts/20261130_gold_reset_linked_only/local-test.mjs
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const pglitePath = process.env.PGLITE;
if (!pglitePath) {
  console.error('Set PGLITE to @electric-sql/pglite/dist/index.js');
  process.exit(2);
}
const require = createRequire(pglitePath);
const { PGlite } = await import(pathToFileURL(pglitePath).href);
const { pgcrypto } = await import(pathToFileURL(require.resolve('@electric-sql/pglite/contrib/pgcrypto')).href);

const here = new URL('.', import.meta.url).pathname;
const R = new URL('../../../', import.meta.url).pathname + 'supabase/';
const db = new PGlite({ extensions: { pgcrypto } });
process.on('unhandledRejection', (e) => { console.log('FAIL unexpected error:', e?.message); process.exit(1); });
let pass = 0, fail = 0;
const x = (s) => db.exec(s);
const as = async (role, uid, s) => { await x(`reset role; select set_config('request.jwt.claim.sub','${uid}',false); set role ${role}`); try { return (await db.query(s)).rows; } finally { await x('reset role'); } };
const check = (ok, label, extra = '') => { if (ok) pass++; else fail++; console.log(ok ? 'PASS' : 'FAIL', label, ok ? '' : extra); };
const val = async (role, uid, s) => Object.values((await as(role, uid, s))[0] ?? {})[0];
const sval = async (s) => Object.values((await db.query(s)).rows[0] ?? {})[0];
const expectVal = async (label, role, uid, s, want) => { try { const v = await val(role, uid, s); check(JSON.stringify(v) === JSON.stringify(want), label, JSON.stringify(v)); } catch (e) { check(false, label, e.message); } };

await x(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create schema extensions; create schema storage;
create table auth.users(id uuid primary key, email text unique, email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('sub', current_setting('request.jwt.claim.sub', true), 'amr', '[{"method":"password"}]'::jsonb) $$;
create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1] $$;
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated; grant select,insert,delete on storage.objects to anon, authenticated; grant execute on function storage.foldername(text) to anon, authenticated;
grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated; grant execute on function auth.jwt() to anon, authenticated;
grant usage on schema public, extensions to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;`);
for (const f of ['20261102120000_members_gate_allowlist.sql', '20261102130000_members_gate_email_otp.sql', '20261102140000_courses_payments.sql',
                 '20261102140100_seed_gold_reset.sql', '20261102170000_course_content.sql',
                 '20261102200000_member_code_atomic_reserve.sql', '20261102210000_member_code_tables_rls.sql', '20261102230000_drop_old_member_code_record.sql',
                 '20261111000000_academy_login_membership.sql', '20261111120000_access_requests.sql', '20261111130000_accm_confirm_mailer.sql',
                 '20261115120000_explorer_linked_tiers.sql'])
  await x(fs.readFileSync(R + 'migrations/' + f, 'utf8'));
await x(`update public.training_courses set status = 'open' where slug in ('gold-reset','gold-strategy-basics','gold-advanced-setups')`);
const U = {
  expC: '10000000-0000-0000-0000-000000000001',
  expN: '10000000-0000-0000-0000-000000000002',
  unconf: '10000000-0000-0000-0000-000000000003',
  link: '10000000-0000-0000-0000-000000000004',
  linkNoBuy: '10000000-0000-0000-0000-000000000005',
};
const E = Object.fromEntries(Object.keys(U).map((k) => [k, `${k.toLowerCase()}@example.test`]));
await x(`insert into auth.users values ${Object.keys(U).map((k) => `('${U[k]}','${E[k]}',${k === 'unconf' ? 'null' : 'now()'})`).join(',')}`);
await x(`select private.import_allowlist('[{"email":"${E.link}","role":"client"},{"email":"${E.linkNoBuy}","role":"client"}]')`);
for (const k of ['expC', 'link', 'linkNoBuy']) await as('authenticated', U[k], `select public.record_member_consent('join-v2')`);
await x(`insert into public.course_purchases (user_id, course_id, price_php, amount_entered, payment_code, gcash_ref, receipt_sha256, status, decided_at)
  select '${U.link}', id, price_php, price_php, 'GFX-TEST', '123456789012' || row_number() over (order by slug), repeat(row_number() over (order by slug)::text, 64), 'approved', now()
    from public.training_courses where slug in ('gold-strategy-basics','gold-advanced-setups')`);

const lessonsOf = (slug) => `select count(*)::int from public.training_lessons l join public.training_modules m on m.id = l.module_id
  join public.training_courses c on c.id = m.course_id where c.slug = '${slug}'`;
const published = {};
for (const c of ['gold-reset', 'gold-strategy-basics', 'gold-advanced-setups']) {
  published[c] = await sval(lessonsOf(c) + ` and l.status = 'published'`);
}
check(Object.values(published).every((n) => n > 0), 'fixture: all three courses have published lessons', JSON.stringify(published));

const VERIFY = fs.readFileSync(here + 'verify.sql', 'utf8');
const APPLY = fs.readFileSync(here + '02_apply.sql', 'utf8');
const REVERT = fs.readFileSync(here + '03_revert.sql', 'utf8');
const OPEN_APPLY = fs.readFileSync(here + '../20261129_explorer_gold_reset_open/02_apply.sql', 'utf8');
const expectVerify = async (label, want) => {
  const got = Object.fromEntries((await db.query(VERIFY)).rows.map((r) => [r.fn, r]));
  for (const [fn, state] of Object.entries(want)) {
    const row = got[fn];
    check(row?.state === state && row?.grants_ok === true, `${label}: ${fn} is ${state} (grants_ok)`, JSON.stringify(row));
  }
};
// Full definitions (not only md5) so "byte for byte" covers header, config and grants.
const defShot = async () => JSON.stringify((await db.query(`select p.oid::regprocedure::text n, pg_get_functiondef(p.oid) d, p.proacl::text a
  from pg_proc p where p.oid in (to_regprocedure('public.has_course_access(uuid)'), to_regprocedure('public.my_payment_info(text)'),
    to_regprocedure('private.email_confirmed(uuid)'), to_regprocedure('private.join_consented(uuid)'), to_regprocedure('private.explorer_course(uuid)'))
  order by 1`)).rows);
const pay = (k, slug) => val('authenticated', U[k], `select public.my_payment_info('${slug}')->>'state'`);
const grLessons = (k) => val('authenticated', U[k], lessonsOf('gold-reset')).catch(() => 0);

const linkedChecks = async (label) => {
  await expectVerify(label, { 'public.has_course_access(uuid)': 'LINKED', 'public.my_payment_info(text)': 'LINKED',
    'private.join_consented(uuid)': 'UNCHANGED', 'private.explorer_course(uuid)': 'UNCHANGED' });
  check((await pay('expC', 'gold-reset')) === 'not_member', `${label}: consented Explorer gold-reset = not_member`);
  check((await pay('expN', 'gold-reset')) === 'not_member', `${label}: confirmed never-consented Explorer gold-reset = not_member`);
  check((await grLessons('expC')) === 0, `${label}: consented Explorer cannot read Gold Reset lessons`);
  check((await grLessons('expN')) === 0, `${label}: never-consented Explorer cannot read Gold Reset lessons`);
  check((await grLessons('unconf')) === 0, `${label}: unconfirmed cannot read Gold Reset lessons`);
  check((await pay('linkNoBuy', 'gold-reset')) === 'free', `${label}: Linked gold-reset = free`);
  check((await grLessons('linkNoBuy')) === published['gold-reset'], `${label}: Linked CAN read Gold Reset lessons`);
  check((await pay('link', 'gold-strategy-basics')) === 'approved', `${label}: Linked bought paid course = approved`);
  check((await pay('linkNoBuy', 'gold-strategy-basics')) === 'closed', `${label}: Linked unpaid paid course unchanged (closed)`);
  check((await val('authenticated', U.expC, 'select public.my_membership()')) === 'none', `${label}: Explorer not silently linked`);
};
// AC8: an Explorer with Gold Reset progress keeps it (functions only; no data touched).
await x(`insert into public.training_progress (user_id, lesson_id, practice_done, completed_at)
  select '${U.expC}', l.id, true, now() from public.training_lessons l join public.training_modules m on m.id = l.module_id
    join public.training_courses c on c.id = m.course_id where c.slug = 'gold-reset' limit 2`);
const rowsKept = async () => JSON.stringify((await db.query(`select (select count(*) from public.course_purchases)::int p,
  (select count(*) from public.training_progress where user_id = '${U.expC}')::int g, (select count(*) from private.member_allowlist)::int a`)).rows[0]);
const keep0 = await rowsKept();
check(JSON.parse(keep0).g === 2, 'fixture: Explorer has 2 Gold Reset progress rows');

// ---- Path A: start = S3 (Sprint 3) ----
await expectVerify('A before', { 'public.has_course_access(uuid)': 'S3', 'public.my_payment_info(text)': 'S3', 'private.email_confirmed(uuid)': 'MISSING' });
check((await pay('expC', 'gold-reset')) === 'free', 'A before: consented Explorer gold-reset = free (Sprint 3)');
const s3Shot = await defShot();
try { await x(APPLY); await x(APPLY); check(true, 'A: apply runs twice (idempotent)'); } catch (e) { check(false, 'A: apply twice', e.message); process.exit(1); }
await linkedChecks('A after apply');
await expectVerify('A after apply', { 'private.email_confirmed(uuid)': 'MISSING' });
const linkedShot = await defShot();
try { await x(REVERT); await x(REVERT); check(true, 'A: revert runs twice (idempotent)'); } catch (e) { check(false, 'A: revert twice', e.message); process.exit(1); }
check((await defShot()) === s3Shot, 'A: revert restores the S3 definitions + ACLs byte for byte');
check((await pay('expC', 'gold-reset')) === 'free', 'A after revert: consented Explorer gold-reset = free again');
await x(APPLY);
check((await defShot()) === linkedShot, 'A: re-apply after revert gives the same LINKED definitions');
await x(REVERT);

// ---- Path B: start = OPEN (20261129 applied; this is prod on 29 Nov 2026) ----
await x(OPEN_APPLY);
await expectVerify('B before', { 'public.has_course_access(uuid)': 'OPEN', 'public.my_payment_info(text)': 'OPEN', 'private.email_confirmed(uuid)': 'PRESENT' });
check((await pay('expN', 'gold-reset')) === 'free', 'B before: never-consented Explorer gold-reset = free (#83)');
const openShot = await defShot();
try { await x(APPLY); await x(APPLY); check(true, 'B: apply runs twice (idempotent)'); } catch (e) { check(false, 'B: apply twice', e.message); process.exit(1); }
await linkedChecks('B after apply');
await expectVerify('B after apply', { 'private.email_confirmed(uuid)': 'PRESENT' });
try { await x(REVERT); await x(REVERT); check(true, 'B: revert runs twice (idempotent)'); } catch (e) { check(false, 'B: revert twice', e.message); process.exit(1); }
check((await defShot()) === openShot, 'B: revert restores the OPEN definitions + ACLs byte for byte (email_confirmed kept)');
check((await pay('expN', 'gold-reset')) === 'free', 'B after revert: never-consented Explorer gold-reset = free again');
await x(APPLY);

// ---- QA P3 (PR85): post-checks also cover config and grants. An execute grant that reaches anon through a role aborts. ----
await x(`create role leak_role nologin; grant leak_role to anon; grant execute on function public.my_payment_info(text) to leak_role`);
const leaked = await defShot();
for (const [name, sql] of [['apply', APPLY], ['revert', REVERT]]) {
  try { await x(sql); check(false, `${name} post-check aborts when anon can execute my_payment_info`, 'no error'); }
  catch (e) { check(new RegExp(`post-${name} config/grant check failed for public.my_payment_info`).test(e.message), `${name} post-check aborts when anon can execute my_payment_info`, e.message); await x('rollback').catch(() => {}); }
  check((await defShot()) === leaked, `${name} aborted on the grant check writes nothing`);
}
await x(`revoke execute on function public.my_payment_info(text) from leak_role; revoke leak_role from anon; drop role leak_role`);
await x(`alter function public.has_course_access(uuid) security invoker`);
try { await x(REVERT); check(true, 'revert resets a security-invoker drift to security definer (create or replace) and passes the check'); }
catch (e) { check(false, 'revert after security-invoker drift', e.message); }
check((await db.query(`select prosecdef from pg_proc where oid = to_regprocedure('public.has_course_access(uuid)')`)).rows[0].prosecdef === true, 'after revert: has_course_access is security definer again');
await x(APPLY);

// ---- Drift: apply and revert abort and write nothing ----
await x(`create or replace function public.has_course_access(p_course_id uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$ select false; $$`);
const drifted = await defShot();
for (const [name, sql] of [['apply', APPLY], ['revert', REVERT]]) {
  try { await x(sql); check(false, `${name} aborts on drifted has_course_access`, 'no error'); }
  catch (e) { check(/drifted or mixed/.test(e.message), `${name} aborts on drifted has_course_access`, e.message); await x('rollback').catch(() => {}); }
  check((await defShot()) === drifted, `aborted ${name} writes nothing`);
}
check((await rowsKept()) === keep0, 'AC8: Explorer Gold Reset progress, purchases and allowlist rows unchanged');

console.log(fail ? `FAILED ${fail} (${pass} passed)` : `ALL PASS gold-reset-linked-only (${pass})`);
process.exit(fail ? 1 : 0);
