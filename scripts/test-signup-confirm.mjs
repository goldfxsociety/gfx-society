// Offline tests: Academy signup with Supabase "Confirm email" ON or OFF, emailRedirectTo sanitization,
// and the /auth/callback redirect. No network, no Supabase.
// Run: node --experimental-strip-types scripts/test-signup-confirm.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import { callbackRedirect, emailConfirmRedirect } from "../src/lib/auth/safe-next.ts";
import { signupOutcome } from "../src/lib/auth/signup-outcome.ts";
import { SIGNUP_CONFIRM_COPY } from "../src/content/signup-confirm.ts";

let n = 0;
const t = async (name, fn) => { await fn(); n++; console.log("PASS", name); };
const SITE = "https://gfx-society.vercel.app";
const friendly = (m) => `friendly:${m}`;

// ---- signUp outcome ----
await t("session returned (Confirm email OFF) -> logged in now, unchanged behavior", async () =>
  assert.deepEqual(signupOutcome({ hasSession: true, errorMessage: null }, friendly), { ok: true, needsEmailConfirmation: false }));
await t("no session (Confirm email ON) -> check-email state", async () =>
  assert.deepEqual(signupOutcome({ hasSession: false, errorMessage: null }, friendly), { ok: true, needsEmailConfirmation: true }));
await t("already registered -> same neutral check-email state (no account-existence leak)", async () => {
  for (const m of ["User already registered", "A user with this email address has already been registered", "Email already exists"])
    assert.deepEqual(signupOutcome({ hasSession: false, errorMessage: m }, friendly), { ok: true, needsEmailConfirmation: true }, m);
});
await t("other errors keep their friendly message", async () =>
  assert.deepEqual(signupOutcome({ hasSession: false, errorMessage: "Password should be at least 6 characters" }, friendly), { ok: false, error: "friendly:Password should be at least 6 characters" }));
await t("check-email copy is neutral (no 'we sent to <email>', no 'already exists')", async () => {
  const all = Object.values(SIGNUP_CONFIRM_COPY).join(" ");
  assert.ok(!/already exists|walang account|not registered/i.test(all));
  assert.match(SIGNUP_CONFIRM_COPY.body, /^Kung bago ang account/);
  const page = fs.readFileSync("src/app/signup/page.tsx", "utf8");
  assert.ok(!/sent a confirmation link to \{email\}/.test(page), "page no longer echoes the email in the check-email state");
  assert.ok(!fs.readFileSync("src/app/signup/actions.ts", "utf8").includes("already exists. Try logging in"), "no existence message");
});

// ---- emailRedirectTo ----
await t("F1: always NEXT_PUBLIC_SITE_URL's /auth/callback with encoded safe next", async () => {
  assert.equal(emailConfirmRedirect("/system/join", SITE), `${SITE}/auth/callback?next=%2Fsystem%2Fjoin`);
  assert.equal(emailConfirmRedirect("/system/join?next=%2Ftraining", SITE + "/"), `${SITE}/auth/callback?next=%2Fsystem%2Fjoin%3Fnext%3D%252Ftraining`);
  assert.equal(emailConfirmRedirect(null, SITE), `${SITE}/auth/callback?next=%2F%3Fwelcome%3Dnew`);
});
await t("missing / unsafe next -> default /?welcome=new", async () => {
  for (const bad of [null, undefined, "", "https://evil.test", "//evil.test", "/\\evil.test", "javascript:alert(1)", "/\u0000x", "evil", "/https:x"])
    assert.equal(emailConfirmRedirect(bad, SITE), `${SITE}/auth/callback?next=%2F%3Fwelcome%3Dnew`, String(bad));
});
await t("F1: signup action pins emailRedirectTo to SITE_URL (no request Origin/Host)", async () => {
  const a = fs.readFileSync("src/app/signup/actions.ts", "utf8");
  assert.match(a, /emailConfirmRedirect\(input\.next, SITE_URL\)/);
  assert.match(a, /options: withCaptcha\(\{[\s\S]*?emailRedirectTo,/);
  for (const bad of ["headers()", 'get("origin")', 'get("host")', "x-forwarded"]) assert.ok(!a.includes(bad), bad);
  assert.ok(!fs.readFileSync("src/lib/auth/safe-next.ts", "utf8").includes("siteOrigin"), "no request-origin helper left");
});

// ---- /auth/callback ----
const ok = async () => true, fail = async () => false;
await t("callback: code exchanged -> same-origin safe next", async () => {
  const seen = [];
  assert.equal(await callbackRedirect(`${SITE}/auth/callback?code=abc&next=%2Fsystem%2Fjoin`, async (c) => { seen.push(c); return true; }), `${SITE}/system/join`);
  assert.deepEqual(seen, ["abc"]);
  assert.equal(await callbackRedirect(`${SITE}/auth/callback?code=abc&next=%2F%3Fwelcome%3Dnew`, ok), `${SITE}/?welcome=new`);
});
await t("callback: unsafe next -> /dashboard (default), never off-site", async () => {
  for (const bad of ["https://evil.test", "//evil.test", "/\\evil.test", "javascript:alert(1)"])
    assert.equal(await callbackRedirect(`${SITE}/auth/callback?code=abc&next=${encodeURIComponent(bad)}`, ok), `${SITE}/dashboard`, bad);
  assert.equal(await callbackRedirect(`${SITE}/auth/callback?code=abc`, ok), `${SITE}/dashboard`);
});
await t("callback: missing code -> /login?error=missing_code (no exchange)", async () => {
  let called = false;
  assert.equal(await callbackRedirect(`${SITE}/auth/callback?next=%2Fsystem%2Fjoin`, async () => { called = true; return true; }), `${SITE}/login?error=missing_code`);
  assert.equal(called, false);
});
await t("callback: failed exchange -> /login?error=link_invalid", async () =>
  assert.equal(await callbackRedirect(`${SITE}/auth/callback?code=bad&next=%2Fsystem%2Fjoin`, fail), `${SITE}/login?error=link_invalid`));
await t("callback: token_hash + type verified -> same-origin safe next (no PKCE code)", async () => {
  const seen = [];
  const verify = async (h, typ) => { seen.push([h, typ]); return true; };
  assert.equal(await callbackRedirect(`${SITE}/auth/callback?token_hash=th1&type=email&next=%2F%3Fwelcome%3Dnew`, fail, verify), `${SITE}/?welcome=new`);
  assert.deepEqual(seen, [["th1", "email"]]);
});
await t("callback: token_hash takes precedence over code (no PKCE exchange)", async () => {
  let exchanged = false, verified = false;
  const to = await callbackRedirect(`${SITE}/auth/callback?code=abc&token_hash=th2&type=signup&next=%2Ftraining`, async () => { exchanged = true; return true; }, async () => { verified = true; return true; });
  assert.equal(to, `${SITE}/training`);
  assert.equal(exchanged, false);
  assert.equal(verified, true);
});
await t("callback: bad or missing type / failed verify -> /login?error=link_invalid", async () => {
  assert.equal(await callbackRedirect(`${SITE}/auth/callback?token_hash=th&type=not-a-type`, ok, async () => true), `${SITE}/login?error=link_invalid`);
  assert.equal(await callbackRedirect(`${SITE}/auth/callback?token_hash=th`, ok, async () => true), `${SITE}/login?error=link_invalid`);
  assert.equal(await callbackRedirect(`${SITE}/auth/callback?token_hash=th&type=email`, ok), `${SITE}/login?error=link_invalid`);
  assert.equal(await callbackRedirect(`${SITE}/auth/callback?token_hash=th&type=email`, ok, async () => false), `${SITE}/login?error=link_invalid`);
});
await t("callback route delegates to callbackRedirect + exchangeCodeForSession + verifyOtp", async () => {
  const r = fs.readFileSync("src/app/auth/callback/route.ts", "utf8");
  assert.match(r, /callbackRedirect\(/);
  assert.match(r, /exchangeCodeForSession\(code\)/);
  assert.match(r, /verifyOtp\(\{ type, token_hash: tokenHash \}\)/);
});

console.log(`ALL PASS signup confirm (${n})`);
