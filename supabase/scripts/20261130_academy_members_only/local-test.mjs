// PGlite checks for 20261130_academy_members_only (ACCM-first gate: lessons + levels for Linked members only).
// Applies live migrations through Sprint 3, then a lessons/levels fixture shaped like prod (policy + grants), then this set.
// Local only; never points at a Supabase project. Fake emails only (example.test).
// Run: PGLITE=/tmp/pgl/node_modules/@electric-sql/pglite/dist/index.js node supabase/scripts/20261130_academy_members_only/local-test.mjs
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

// Prod shape on 29 Nov 2026 (read-only check): RLS on, one SELECT policy to {public} with (is_published = true),
// default Supabase grants (anon + authenticated have all table privileges). Base schema was created outside migrations.
await x(`create table public.levels (id uuid primary key default gen_random_uuid(), slug text unique, title text, is_published boolean not null default false);
create table public.lessons (id uuid primary key default gen_random_uuid(), level_id uuid references public.levels(id), slug text, title text, body text, is_published boolean not null default false);
alter table public.levels enable row level security; alter table public.lessons enable row level security;
create policy "Published lessons are public" on public.lessons for select using (is_published = true);
create policy "Published levels are public" on public.levels for select using (is_published = true);
insert into public.levels (slug, title, is_published) values ('level-1', 'L1', true), ('level-x', 'Draft', false);
insert into public.lessons (level_id, slug, title, body, is_published)
  select id, 'lesson-' || n, 'Lesson ' || n, 'secret body', n <> 3 from public.levels, generate_series(1, 3) n where slug = 'level-1';`);

const U = { expl: '10000000-0000-0000-0000-000000000001', link: '10000000-0000-0000-0000-000000000004', grace: '10000000-0000-0000-0000-000000000006' };
const E = Object.fromEntries(Object.keys(U).map((k) => [k, `${k}@example.test`]));
await x(`insert into auth.users values ${Object.keys(U).map((k) => `('${U[k]}','${E[k]}',now())`).join(',')}`);
await x(`select private.import_allowlist('[{"email":"${E.link}","role":"client"}]')`);
await as('authenticated', U.expl, `select public.record_member_consent('join-v2')`);
await as('authenticated', U.link, `select public.record_member_consent('join-v2')`);

const VERIFY = fs.readFileSync(here + 'verify.sql', 'utf8');
const APPLY = fs.readFileSync(here + '02_apply.sql', 'utf8');
const REVERT = fs.readFileSync(here + '03_revert.sql', 'utf8');
const BACKUP = fs.readFileSync(here + '01_backup.sql', 'utf8');
const states = async () => Object.fromEntries((await db.query(VERIFY)).rows.map((r) => [r.obj, r.state]));
const expectStates = async (label, s) => { const got = await states(); check(got['public.lessons'] === s && got['public.levels'] === s && got['public.is_member()'] === 'UNCHANGED', `${label}: lessons + levels ${s}, is_member UNCHANGED`, JSON.stringify(got)); };
const cnt = (role, uid, t) => val(role, uid, `select count(*)::int from public.${t}`).catch((e) => (/permission denied/.test(e.message) ? 'denied' : e.message));
const backupShot = async () => JSON.stringify((await db.query(BACKUP)).rows);

check((await val('authenticated', U.link, 'select public.my_membership()')) === 'active', 'fixture: Linked user is active');
check((await val('authenticated', U.expl, 'select public.my_membership()')) === 'none', 'fixture: Explorer is none');
await expectStates('before', 'PUBLIC');
check((await cnt('anon', '', 'lessons')) === 2, 'before: anon reads 2 published lessons (the gap this closes)');
const before = await backupShot();
check(JSON.parse(before).length === 4, 'backup: 2 policy rows + 2 acl rows', before);

try { await x(APPLY); await x(APPLY); check(true, 'apply runs twice (idempotent)'); } catch (e) { check(false, 'apply runs twice', e.message); process.exit(1); }
await expectStates('after apply', 'MEMBERS');
for (const t of ['lessons', 'levels']) {
  check((await cnt('anon', '', t)) === 'denied', `after: anon has no SELECT on ${t} (permission denied, 0 rows)`);
  check((await cnt('authenticated', U.expl, t)) === 0, `after: Explorer (consented, not Linked) reads 0 ${t}`);
}
check((await cnt('authenticated', U.link, 'lessons')) === 2, 'after: Linked reads the 2 published lessons (draft hidden)');
check((await cnt('authenticated', U.link, 'levels')) === 1, 'after: Linked reads the 1 published level');
const afterShot = await backupShot();

try { await x(REVERT); await x(REVERT); check(true, 'revert runs twice (idempotent)'); } catch (e) { check(false, 'revert runs twice', e.message); process.exit(1); }
await expectStates('after revert', 'PUBLIC');
check((await backupShot()) === before, 'revert restores policies (name, roles, qual) and relacl byte for byte vs 01_backup.sql');
check((await cnt('anon', '', 'lessons')) === 2, 'after revert: anon reads published lessons again');
await x(APPLY);
check((await backupShot()) === afterShot, 're-apply after revert gives the same AFTER shape');

// Drift: an extra policy makes apply and revert abort with nothing written.
await x(`create policy "extra" on public.levels for select to anon using (true)`);
const drifted = await backupShot();
for (const [name, sql] of [['apply', APPLY], ['revert', REVERT]]) {
  try { await x(sql); check(false, `${name} aborts on drifted levels policies`, 'no error'); }
  catch (e) { check(/drifted or mixed/.test(e.message), `${name} aborts on drifted levels policies`, e.message); await x('rollback').catch(() => {}); }
  check((await backupShot()) === drifted, `aborted ${name} writes nothing`);
}

console.log(fail ? `FAILED ${fail} (${pass} passed)` : `ALL PASS academy-members-only (${pass})`);
process.exit(fail ? 1 : 0);
