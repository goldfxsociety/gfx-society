// PGlite checks for 20261129_explorer_gold_reset_open (Gold Reset free for confirmed Explorers).
// Applies live migrations through 20261115120000_explorer_linked_tiers.sql, then this script set.
// Local only; never points at a Supabase project. Fake emails only (example.test).
// Run: PGLITE=/tmp/pgl/node_modules/@electric-sql/pglite/dist/index.js node supabase/scripts/20261129_explorer_gold_reset_open/local-test.mjs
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
const verifyMap = async () => Object.fromEntries((await db.query(VERIFY)).rows.map((r) => [r.fn, r]));
const expectVerify = async (label, want) => {
  const got = await verifyMap();
  for (const [fn, state] of Object.entries(want)) {
    const row = got[fn];
    check(row?.state === state && row?.grants_ok === true, `${label}: ${fn} is ${state} (grants_ok)`, JSON.stringify(row));
  }
};

const accessShot = async () => JSON.stringify((await db.query(`select n.nspname||'.'||p.proname as n, md5(p.prosrc) m
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where p.oid in (to_regprocedure('public.has_course_access(uuid)'), to_regprocedure('public.my_payment_info(text)'),
                  to_regprocedure('private.email_confirmed(uuid)'), to_regprocedure('private.join_consented(uuid)'))
  order by 1`)).rows);

await expectVerify('before apply', {
  'public.has_course_access(uuid)': 'BEFORE',
  'public.my_payment_info(text)': 'BEFORE',
  'private.email_confirmed(uuid)': 'MISSING',
  'private.join_consented(uuid)': 'UNCHANGED',
  'private.explorer_course(uuid)': 'UNCHANGED',
});
await expectVal('before: consented Explorer gold-reset = free', 'authenticated', U.expC, `select public.my_payment_info('gold-reset')->>'state'`, 'free');
await expectVal('before: never-consented Explorer gold-reset = not_member', 'authenticated', U.expN, `select public.my_payment_info('gold-reset')->>'state'`, 'not_member');
await expectVal('before: unconfirmed gold-reset = not_member', 'authenticated', U.unconf, `select public.my_payment_info('gold-reset')->>'state'`, 'not_member');
await expectVal('before: consented Explorer paid = not_member', 'authenticated', U.expC, `select public.my_payment_info('gold-strategy-basics')->>'state'`, 'not_member');
check((await val('authenticated', U.expC, lessonsOf('gold-reset'))) === published['gold-reset'], 'before: consented Explorer CAN read Gold Reset lessons');
check((await val('authenticated', U.expN, lessonsOf('gold-reset')).catch(() => 0)) === 0, 'before: never-consented Explorer cannot read Gold Reset lessons');

const APPLY = fs.readFileSync(here + '02_apply.sql', 'utf8');
try { await x(APPLY); await x(APPLY); check(true, 'apply.sql runs twice (idempotent)'); } catch (e) { check(false, 'apply.sql runs twice', e.message); process.exit(1); }

await expectVerify('after apply', {
  'public.has_course_access(uuid)': 'AFTER',
  'public.my_payment_info(text)': 'AFTER',
  'private.email_confirmed(uuid)': 'AFTER',
  'private.join_consented(uuid)': 'UNCHANGED',
  'private.explorer_course(uuid)': 'UNCHANGED',
});
await expectVal('after: consented Explorer gold-reset = free', 'authenticated', U.expC, `select public.my_payment_info('gold-reset')->>'state'`, 'free');
await expectVal('after: never-consented Explorer gold-reset = free', 'authenticated', U.expN, `select public.my_payment_info('gold-reset')->>'state'`, 'free');
await expectVal('after: unconfirmed gold-reset = not_member', 'authenticated', U.unconf, `select public.my_payment_info('gold-reset')->>'state'`, 'not_member');
await expectVal('after: never-consented Explorer paid = not_member', 'authenticated', U.expN, `select public.my_payment_info('gold-strategy-basics')->>'state'`, 'not_member');
await expectVal('after: consented Explorer paid = not_member', 'authenticated', U.expC, `select public.my_payment_info('gold-advanced-setups')->>'state'`, 'not_member');
await expectVal('after: Linked unpaid paid course unchanged (closed)', 'authenticated', U.linkNoBuy, `select public.my_payment_info('gold-strategy-basics')->>'state'`, 'closed');
await expectVal('after: Linked bought paid course = approved', 'authenticated', U.link, `select public.my_payment_info('gold-strategy-basics')->>'state'`, 'approved');
check((await val('authenticated', U.expC, lessonsOf('gold-reset'))) === published['gold-reset'], 'after: consented Explorer CAN read Gold Reset lessons');
check((await val('authenticated', U.expN, lessonsOf('gold-reset'))) === published['gold-reset'], 'after: never-consented Explorer CAN read Gold Reset lessons');
check((await val('authenticated', U.unconf, lessonsOf('gold-reset')).catch(() => 0)) === 0, 'after: unconfirmed cannot read Gold Reset lessons');
check((await val('authenticated', U.expN, lessonsOf('gold-strategy-basics')).catch(() => 0)) === 0, 'after: never-consented Explorer cannot read paid lessons');
await expectVal('after: never-consented Explorer is still not linked', 'authenticated', U.expN, 'select public.my_membership()', 'none');
await expectVal('after: consented Explorer (not on allowlist) is still not linked', 'authenticated', U.expC, 'select public.my_membership()', 'none');
await expectVal('after: Linked membership unchanged', 'authenticated', U.link, 'select public.my_membership()', 'active');

const afterShot = await accessShot();
const REVERT = fs.readFileSync(here + '03_revert.sql', 'utf8');
try { await x(REVERT); await x(REVERT); check(true, 'revert.sql runs twice (idempotent)'); } catch (e) { check(false, 'revert.sql runs twice', e.message); process.exit(1); }
await expectVerify('after revert', {
  'public.has_course_access(uuid)': 'BEFORE',
  'public.my_payment_info(text)': 'BEFORE',
  'private.email_confirmed(uuid)': 'MISSING',
  'private.join_consented(uuid)': 'UNCHANGED',
  'private.explorer_course(uuid)': 'UNCHANGED',
});
await expectVal('after revert: never-consented Explorer gold-reset = not_member', 'authenticated', U.expN, `select public.my_payment_info('gold-reset')->>'state'`, 'not_member');
check((await val('authenticated', U.expN, lessonsOf('gold-reset')).catch(() => 0)) === 0, 'after revert: never-consented Explorer cannot read Gold Reset lessons');
await expectVal('after revert: consented Explorer gold-reset = free', 'authenticated', U.expC, `select public.my_payment_info('gold-reset')->>'state'`, 'free');

try { await x(APPLY); check(true, 're-apply after revert works'); } catch (e) { check(false, 're-apply after revert works', e.message); }
await expectVal('re-apply: never-consented Explorer gold-reset = free', 'authenticated', U.expN, `select public.my_payment_info('gold-reset')->>'state'`, 'free');
check((await accessShot()) === afterShot, 're-apply restores the same function md5s as the first apply');

// Drift: change has_course_access after apply; revert must abort and write nothing.
await x(`create or replace function public.has_course_access(p_course_id uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$ select false; $$`);
const drifted = await accessShot();
try {
  await x(REVERT);
  check(false, 'revert aborts on drifted has_course_access', 'no error');
} catch (e) {
  check(/drifted or mixed/.test(e.message), 'revert aborts on drifted has_course_access', e.message);
  await x('rollback').catch(() => {});
}
check((await accessShot()) === drifted, 'aborted revert writes nothing (function bodies unchanged from the drift)');

console.log(fail ? `FAILED ${fail} (${pass} passed)` : `ALL PASS explorer-gold-reset (${pass})`);
process.exit(fail ? 1 : 0);
