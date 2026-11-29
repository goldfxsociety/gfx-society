// PGlite checks for 20261130_diagnostic_members_only (diagnostic answer-key: Linked only).
// Applies diagnostic + membership migrations, then this set. Local only; never points at a
// Supabase project. Fake emails only (example.test).
// Run: PGLITE=/tmp/pgl/node_modules/@electric-sql/pglite/dist/index.js node supabase/scripts/20261130_diagnostic_members_only/local-test.mjs
import { createRequire } from 'node:module';
import fs from 'node:fs';
import process from 'node:process';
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
let pass = 0;
let fail = 0;
const x = (s) => db.exec(s);
const as = async (role, uid, s) => {
  await x(`reset role; select set_config('request.jwt.claim.sub','${uid}',false); set role ${role}`);
  try { return (await db.query(s)).rows; } finally { await x('reset role'); }
};
const check = (ok, label, extra = '') => { if (ok) pass += 1; else fail += 1; console.log(ok ? 'PASS' : 'FAIL', label, ok ? '' : extra); };
const val = async (role, uid, s) => Object.values((await as(role, uid, s))[0] ?? {})[0];
const expectVal = async (label, role, uid, s, want) => {
  try {
    const v = await val(role, uid, s);
    check(JSON.stringify(v) === JSON.stringify(want), label, JSON.stringify(v));
  } catch (e) { check(false, label, e.message); }
};
const expectErr = async (label, role, uid, s, re) => {
  try { await as(role, uid, s); check(false, label, 'no error'); } catch (e) { check(re.test(e.message), label, e.message); }
};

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

// Phase 2A FKs (levels/lessons) and the grading RPC's analytics insert. Base schema was created outside migrations.
await x(`create table public.levels (id uuid primary key default gen_random_uuid(), slug text unique, title text, is_published boolean not null default false);
create table public.lessons (id uuid primary key default gen_random_uuid(), level_id uuid references public.levels(id), slug text, title text, body text, is_published boolean not null default false);
create table public.analytics_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users(id) on delete cascade,
  event_name text not null,
  entity_id uuid,
  metadata jsonb,
  created_at timestamptz not null default now()
);
alter table public.analytics_events enable row level security;
create policy "users can insert own events" on public.analytics_events for insert with check (auth.uid() = user_id);`);

await x(fs.readFileSync(R + 'migrations/20261003142608_phase2a_diagnostic.sql', 'utf8'));
await x(`revoke execute on function public.submit_diagnostic_answer(uuid, uuid, integer) from public, anon;
revoke execute on function public.skip_diagnostic_question(uuid, uuid) from public, anon;
revoke execute on function public.get_diagnostic_results(uuid) from public, anon;
grant execute on function public.submit_diagnostic_answer(uuid, uuid, integer) to authenticated;
grant execute on function public.skip_diagnostic_question(uuid, uuid) to authenticated;
grant execute on function public.get_diagnostic_results(uuid) to authenticated;
alter function public.submit_diagnostic_answer(uuid, uuid, integer) set search_path = public, pg_temp;
alter function public.skip_diagnostic_question(uuid, uuid) set search_path = public, pg_temp;
alter function public.get_diagnostic_results(uuid) set search_path = public, pg_temp;`);
await x(fs.readFileSync(R + 'migrations/20261018120640_diagnostic_questions_column_grants.sql', 'utf8'));

// Membership migrations call extensions.gen_random_bytes / extensions.digest (Supabase pgcrypto schema).
// PGlite's CREATE EXTENSION pgcrypto (from Phase 2A) installs those functions in public.
await x(`create or replace function extensions.gen_random_bytes(n integer) returns bytea language sql as $$ select public.gen_random_bytes(n) $$;
create or replace function extensions.digest(t text, algo text) returns bytea language sql immutable as $$ select public.digest(t, algo) $$;
create or replace function extensions.digest(t bytea, algo text) returns bytea language sql immutable as $$ select public.digest(t, algo) $$;
grant usage on schema extensions to anon, authenticated, service_role;
grant execute on all functions in schema extensions to anon, authenticated, service_role;`);


for (const f of [
  '20261102120000_members_gate_allowlist.sql', '20261102130000_members_gate_email_otp.sql', '20261102140000_courses_payments.sql',
  '20261102140100_seed_gold_reset.sql', '20261102170000_course_content.sql',
  '20261102200000_member_code_atomic_reserve.sql', '20261102210000_member_code_tables_rls.sql', '20261102230000_drop_old_member_code_record.sql',
  '20261111000000_academy_login_membership.sql', '20261111120000_access_requests.sql', '20261111130000_accm_confirm_mailer.sql',
  '20261115120000_explorer_linked_tiers.sql',
]) {
  await x(fs.readFileSync(R + 'migrations/' + f, 'utf8'));
}

const U = { expl: '10000000-0000-0000-0000-000000000001', link: '10000000-0000-0000-0000-000000000004' };
const E = Object.fromEntries(Object.keys(U).map((k) => [k, `${k}@example.test`]));
await x(`insert into auth.users values ${Object.keys(U).map((k) => `('${U[k]}','${E[k]}',now())`).join(',')}`);
await x(`select private.import_allowlist('[{"email":"${E.link}","role":"client"}]')`);
await as('authenticated', U.expl, `select public.record_member_consent('join-v2')`);
await as('authenticated', U.link, `select public.record_member_consent('join-v2')`);

await x(`insert into public.diagnostic_questions
  (question_key, competency_key, question, options, correct_index, explanation, question_type, difficulty, order_index, is_published)
  values ('test_q1', 'foundations', 'Fixture question?', '["no","yes"]'::jsonb, 1, 'because yes', 'text', 'easy', 9000, true)`);
const qid = (await db.query("select id::text as id from public.diagnostic_questions where question_key = 'test_q1'")).rows[0].id;

const VERIFY = fs.readFileSync(here + 'verify.sql', 'utf8');
const APPLY = fs.readFileSync(here + '02_apply.sql', 'utf8');
const REVERT = fs.readFileSync(here + '03_revert.sql', 'utf8');
const BACKUP = fs.readFileSync(here + '01_backup.sql', 'utf8');
const states = async () => Object.fromEntries((await db.query(VERIFY)).rows.map((r) => [r.obj, r.state]));
const expectStates = async (label, changed, unchanged = 'UNCHANGED') => {
  const got = await states();
  const ok = got['public.diagnostic_sessions'] === changed
    && got['public.submit_diagnostic_answer'] === changed
    && got['public.get_diagnostic_results'] === changed
    && got['public.skip_diagnostic_question'] === unchanged
    && got['public.is_member()'] === unchanged
    && got['public.diagnostic_questions'] === unchanged;
  check(ok, `${label}: sessions+submit+results ${changed}; skip, is_member, questions ${unchanged}`, JSON.stringify(got));
};
const backupShot = async () => JSON.stringify((await db.query(BACKUP)).rows);

check((await val('authenticated', U.link, 'select public.my_membership()')) === 'active', 'fixture: Linked user is active');
check((await val('authenticated', U.expl, 'select public.my_membership()')) === 'none', 'fixture: Explorer is none');
await expectStates('before', 'OPEN');

// The gap this closes: any signed-in user can complete a session and read the answer key.
const explSid = await val('authenticated', U.expl, 'insert into public.diagnostic_sessions default values returning id::text');
check(typeof explSid === 'string' && explSid.length > 0, 'before: Explorer can insert a diagnostic session');
await expectVal('before: Explorer submit_diagnostic_answer returns right/wrong (true)', 'authenticated', U.expl,
  `select public.submit_diagnostic_answer('${explSid}'::uuid, '${qid}'::uuid, 1)`, true);
await as('authenticated', U.expl, `update public.diagnostic_sessions set status = 'completed', completed_at = now() where id = '${explSid}'::uuid`);
const explResults = await as('authenticated', U.expl, `select correct_index, explanation from public.get_diagnostic_results('${explSid}'::uuid)`);
check(explResults.length === 1 && explResults[0].correct_index === 1 && explResults[0].explanation === 'because yes',
  'before: Explorer get_diagnostic_results returns correct_index + explanation (the gap)', JSON.stringify(explResults));

await expectVal('before: anon can read a published question (no answer cols)', 'anon', '',
  `select question from public.diagnostic_questions where question_key = 'test_q1'`, 'Fixture question?');
await expectErr('before: anon cannot select correct_index', 'anon', '',
  'select correct_index from public.diagnostic_questions', /permission denied|column/i);
await expectErr('before: authenticated Explorer cannot select explanation from the table', 'authenticated', U.expl,
  'select explanation from public.diagnostic_questions', /permission denied|column/i);

const before = await backupShot();

try { await x(APPLY); await x(APPLY); check(true, 'apply runs twice (idempotent)'); } catch (e) { check(false, 'apply runs twice', e.message); process.exit(1); }
await expectStates('after apply', 'MEMBERS');

await expectErr('after: Explorer insert is denied by RLS', 'authenticated', U.expl,
  'insert into public.diagnostic_sessions default values returning id', /row-level security|violates/i);
const explStatus = await val('authenticated', U.expl, `select status from public.diagnostic_sessions where id = '${explSid}'::uuid`);
await as('authenticated', U.expl, `update public.diagnostic_sessions set status = 'in_progress' where id = '${explSid}'::uuid`);
const explStatus2 = await val('authenticated', U.expl, `select status from public.diagnostic_sessions where id = '${explSid}'::uuid`);
check(explStatus === 'completed' && explStatus2 === 'completed', 'after: Explorer update writes 0 rows (status unchanged)');
check((await val('authenticated', U.expl, 'select count(*)::int from public.diagnostic_sessions')) === 1,
  'after: Explorer can still SELECT their existing session');
await expectErr('after: Explorer submit_diagnostic_answer raises not a member', 'authenticated', U.expl,
  `select public.submit_diagnostic_answer('${explSid}'::uuid, '${qid}'::uuid, 0)`, /not a member/);
await expectErr('after: Explorer get_diagnostic_results raises not a member', 'authenticated', U.expl,
  `select * from public.get_diagnostic_results('${explSid}'::uuid)`, /not a member/);

const linkSid = await val('authenticated', U.link, 'insert into public.diagnostic_sessions default values returning id::text');
check(typeof linkSid === 'string' && linkSid.length > 0, 'after: Linked can insert a diagnostic session');
await expectVal('after: Linked submit_diagnostic_answer still grades', 'authenticated', U.link,
  `select public.submit_diagnostic_answer('${linkSid}'::uuid, '${qid}'::uuid, 1)`, true);
await as('authenticated', U.link, `update public.diagnostic_sessions set status = 'completed', completed_at = now() where id = '${linkSid}'::uuid`);
const linkResults = await as('authenticated', U.link, `select correct_index, explanation from public.get_diagnostic_results('${linkSid}'::uuid)`);
check(linkResults.length === 1 && linkResults[0].correct_index === 1 && linkResults[0].explanation === 'because yes',
  'after: Linked get_diagnostic_results still returns the review payload', JSON.stringify(linkResults));

await expectVal('after: anon question access unchanged', 'anon', '',
  `select question from public.diagnostic_questions where question_key = 'test_q1'`, 'Fixture question?');
await expectErr('after: anon still cannot select correct_index', 'anon', '',
  'select correct_index from public.diagnostic_questions', /permission denied|column/i);

const afterShot = await backupShot();
check((await db.query(`select md5(prosrc) as m from pg_proc where oid = to_regprocedure('public.skip_diagnostic_question(uuid,uuid)')`)).rows[0].m === '79d472224af8a502443fb43c7ba85a59',
  'after: skip_diagnostic_question body unchanged');

try { await x(REVERT); await x(REVERT); check(true, 'revert runs twice (idempotent)'); } catch (e) { check(false, 'revert runs twice', e.message); process.exit(1); }
await expectStates('after revert', 'OPEN');
check((await backupShot()) === before, 'revert restores policies, function bodies/config/grants and questions column SELECT byte for byte vs 01_backup.sql');
await expectVal('after revert: Explorer can insert again', 'authenticated', U.expl,
  'insert into public.diagnostic_sessions default values returning (id is not null)', true);
await expectVal('after revert: Explorer get_diagnostic_results returns the answer key again', 'authenticated', U.expl,
  `select correct_index from public.get_diagnostic_results('${explSid}'::uuid)`, 1);

await x(APPLY);
check((await backupShot()) === afterShot, 're-apply after revert gives the same AFTER shape');
await expectStates('after re-apply', 'MEMBERS');

await x(`create policy "extra" on public.diagnostic_sessions for select to anon using (true)`);
const drifted = await backupShot();
for (const [name, sql] of [['apply', APPLY], ['revert', REVERT]]) {
  try { await x(sql); check(false, `${name} aborts on drifted sessions policies`, 'no error'); } catch (e) {
    check(/drifted or mixed/.test(e.message), `${name} aborts on drifted sessions policies`, e.message);
    await x('rollback').catch(() => {});
  }
  check((await backupShot()) === drifted, `aborted ${name} writes nothing`);
}

console.log(fail ? `FAILED ${fail} (${pass} passed)` : `ALL PASS diagnostic-members-only (${pass})`);
process.exit(fail ? 1 : 0);
