// Offline unit tests for access journey v2 (spec access-journey-spec.md): request action logic, journey-1 `next`
// helpers, Manila dates, J4 template, copy rules, privacy line, /accm + /broker one gold CTA, F2.
// Run: node --experimental-strip-types scripts/test-access-request.mjs   (Node >= 22.15, no network)
import assert from "node:assert/strict";
import fs from "node:fs";
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";

const SRC = pathToFileURL(`${process.cwd()}/src/`).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@/")) return { url: new URL(`${specifier.slice(2)}.ts`, SRC).href, shortCircuit: true };
    return next(specifier, context);
  },
});

const AR = await import("../src/lib/members/access-request.ts");
const { memberNext, joinPath, joinLoginPath, joinSignupPath, linkedLanding, MEMBERS_HOME, JOIN_LOGIN_PATH } = await import("../src/lib/members/routes.ts");
const { REQUEST_COPY, REQUEST_COPY_EN, TRANSFER_COPY, TRANSFER_COPY_EN, TRANSFER_TEMPLATE, TRANSFER_TEMPLATE_TEXT, JOIN_SYSTEM_CTA, REQUEST_CONSENT_VERSION } =
  await import("../src/content/access-request.ts");

let n = 0;
const t = async (name, fn) => { await fn(); n++; console.log("PASS", name); };
const read = (f) => fs.readFileSync(f, "utf8");

// ---- journey 1: safe next ----
await t("memberNext: safe same-site paths kept; unsafe / missing / join loop -> /training", async () => {
  assert.equal(memberNext("/courses/gold-reset/l1"), "/courses/gold-reset/l1");
  for (const bad of [null, "", "https://evil.test", "//evil.test", "/\\evil", "javascript:alert(1)", "/system/join", "/system/join?next=/x", "/system/join/confirm"])
    assert.equal(memberNext(bad), MEMBERS_HOME, String(bad));
});
await t("joinPath / joinLoginPath / joinSignupPath carry next; default equals the PR66 constants", async () => {
  assert.equal(joinPath(null), "/system/join");
  assert.equal(joinPath("/training"), "/system/join");
  assert.equal(joinPath("/courses/a/b"), "/system/join?next=%2Fcourses%2Fa%2Fb");
  assert.equal(joinLoginPath(""), JOIN_LOGIN_PATH);
  assert.equal(joinLoginPath("/courses/a/b"), "/login?next=%2Fsystem%2Fjoin%3Fnext%3D%252Fcourses%252Fa%252Fb");
  assert.equal(joinSignupPath("https://evil.test"), "/signup?next=%2Fsystem%2Fjoin");
  // round trip: /login hands `next` to safeNextPath, which must accept it
  const inner = decodeURIComponent(joinLoginPath("/courses/a/b").split("next=")[1]);
  assert.equal(inner, "/system/join?next=%2Fcourses%2Fa%2Fb");
});
await t("join action + page use the safe next helpers; consent remembered via my_join_state", async () => {
  const a = read("src/app/system/join/actions.ts");
  // ACCM-first gate §2 E: match -> F (/training?linked=1) or the safe deep link; no_match never redirects into lessons.
  assert.equal(a.match(/redirect\(linkedLanding\(next\)\)/g)?.length, 2);
  assert.doesNotMatch(a, /no_match"[^\n]*redirect|isGoldResetPath/);
  assert.equal(linkedLanding(""), "/training?linked=1");
  assert.equal(linkedLanding("/academy"), "/training?linked=1");
  assert.equal(linkedLanding("/academy/foundations/x"), "/academy/foundations/x");
  assert.equal(linkedLanding("https://evil.test"), "/training?linked=1");
  // Login comes back to the same door (PH or EN); join_base is whitelisted by joinBaseFrom.
  assert.equal(a.match(/redirect\(joinLoginPath\(next, joinBaseFrom\(formData\.get\("join_base"\)\)\)\)/g)?.length, 2);
  assert.match(a, /rpc\("my_join_state"\)/);
  assert.match(a, /formData\.get\("consent"\) === "on" \|\| \(await d\.consentRecorded\(\)\)/);
  const p = read("src/app/system/join/join-view.tsx");
  assert.match(p, /if \(membership !== "none"\) redirect\(dest\)/);
  assert.match(read("src/lib/members/membership.ts"), /redirect\(joinPath\(path\)\)/);
});

// ---- request action logic ----
const mk = (o = {}) => {
  const log = [];
  return { log, deps: {
    loggedIn: async () => { log.push("user"); return o.loggedIn ?? true; },
    submit: async (accm, ib) => { log.push(["rpc", accm, ib]); return o.rpc === undefined ? "pending" : o.rpc; },
    ...(o.send ? { sendConfirm: async () => { log.push("send"); return o.send === "ok"; } } : {}),
  } };
};
const IN = (o = {}) => ({ accmEmail: "", ibName: "", consent: true, ...o });
const ME = "me@example.test";
await t("logged out -> login_required, no RPC", async () => { const m = mk({ loggedIn: false }); assert.equal(await AR.submitRequest(m.deps, IN(), null), "login_required"); assert.deepEqual(m.log, ["user"]); });
await t("consent not ticked -> consent_required, no RPC", async () => { const m = mk(); assert.equal(await AR.submitRequest(m.deps, IN({ consent: false }), ME), "consent_required"); assert.equal(m.log.length, 1); });
await t("mail not live (injected false = rollback state): ACCM email ignored (never sent to the RPC), IB name cleaned", async () => {
  const m = mk();
  assert.equal(await AR.submitRequest(m.deps, IN({ accmEmail: "other@example.test", ibName: " Team  https://x.test/a Ana " }), ME, false), "pending");
  assert.deepEqual(m.log[1], ["rpc", null, "Team Ana"]);
});
await t("live by default (go-live): the flag is true and the default call passes the ACCM email to the RPC", async () => {
  assert.equal(AR.ACCM_CONFIRM_MAIL_LIVE, true);
  const m = mk({ rpc: "pending" });
  assert.equal(await AR.submitRequest(m.deps, IN({ accmEmail: " Other@Example.test ", ibName: "Team Ana" }), ME), "pending");
  assert.deepEqual(m.log[1], ["rpc", "other@example.test", "Team Ana"]);
  assert.equal(AR.validateRequest(IN({ accmEmail: "Ana <a@example.test>" }), ME), "invalid_email", "default validation is the live one");
});
await t("mail live: invalid / same ACCM email caught before the RPC", async () => {
  for (const [v, want] of [["nope", "invalid_email"], ["a@b", "invalid_email"], ["x".repeat(250) + "@a.test", "invalid_email"], [" ME@example.test ", "same_email"],
                           // Q5: plain addr-spec only (no display names, <>, quotes, commas, spaces, CR/LF)
                           ["Ana <a@example.test>", "invalid_email"], ["<a@example.test>", "invalid_email"], ['"a"@example.test', "invalid_email"],
                           ["a,b@example.test", "invalid_email"], ["a b@example.test", "invalid_email"], ["a@example.test\r\nBcc: b@example.test", "invalid_email"]]) {
    const m = mk(); assert.equal(await AR.submitRequest(m.deps, IN({ accmEmail: v }), ME, true), want, v); assert.equal(m.log.length, 1);
  }
});
await t("mail live: awaiting -> sends the link; no mailer or failed send -> neutral error (never claims 'sent')", async () => {
  assert.equal(await AR.submitRequest(mk({ rpc: "awaiting_email_confirm", send: "ok" }).deps, IN({ accmEmail: "o@example.test" }), ME, true), "awaiting_email_confirm");
  assert.equal(await AR.submitRequest(mk({ rpc: "awaiting_email_confirm", send: "fail" }).deps, IN({ accmEmail: "o@example.test" }), ME, true), "error");
  assert.equal(await AR.submitRequest(mk({ rpc: "awaiting_email_confirm" }).deps, IN({ accmEmail: "o@example.test" }), ME, true), "error");
  assert.equal(await AR.submitRequest(mk({ rpc: "awaiting_email_confirm", send: "ok" }).deps, IN(), ME, false), "error");
});
for (const r of ["pending", "matched", "unverified_email", "already_member", "invalid_email", "same_email", "rate_limited"])
  await t(`RPC '${r}' -> '${r}'`, async () => assert.equal(await AR.submitRequest(mk({ rpc: r }).deps, IN(), ME), r));
await t("RPC none -> login_required; join_consent_required / null / unknown -> error", async () => {
  assert.equal(await AR.submitRequest(mk({ rpc: "none" }).deps, IN(), ME), "login_required");
  for (const r of ["join_consent_required", null, "", "expired", "weird"]) assert.equal(await AR.submitRequest(mk({ rpc: r }).deps, IN(), ME), "error", String(r));
});
await t("cleanIbName mirrors SQL: no URLs/domains/control chars, max 60", async () => {
  assert.equal(AR.cleanIbName("Sub IB https://evil.test/x www.spam.test Juan dela Cruz evil.com"), "Sub IB Juan dela Cruz");
  assert.equal(AR.cleanIbName("a\u0000b\nc"), "a b c");
  assert.equal(AR.cleanIbName("x".repeat(80)).length, 60);
  assert.equal(AR.cleanIbName("   "), "");
});

// ---- dates ----
await t("nextFirstManila: next month's 1st in Asia/Manila", async () => {
  assert.equal(AR.nextFirstManila(new Date("2026-11-11T06:00:00Z")), "Dec 1, 2026");
  assert.equal(AR.nextFirstManila(new Date("2026-12-15T00:00:00Z")), "Jan 1, 2027");
  assert.equal(AR.nextFirstManila(new Date("2026-11-30T16:30:00Z")), "Jan 1, 2027", "00:30 Dec 1 Manila -> Jan 1");
  assert.equal(AR.nextFirstManila(new Date("2026-11-30T15:59:00Z")), "Dec 1, 2026", "23:59 Nov 30 Manila");
  assert.equal(AR.manilaDate("2026-11-10T17:00:00Z"), "Nov 11, 2026");
});
await t("active-request copy uses the dates verbatim", async () => {
  // Sprint 3 (explorer-linked-tiers-spec §2.2): neutral, no date / cadence promise.
  assert.equal(REQUEST_COPY.activeRequest("Nov 11, 2026"),
    "May active request ka na, submitted Nov 11, 2026. Iche-check namin at iu-update ka.");
  assert.equal(REQUEST_COPY_EN.activeRequest("Nov 11, 2026"),
    "You already have an active request, submitted Nov 11, 2026. We'll check and update you.");
});
await t("confirm link: pinned to site URL, 64-hex token only, token in the fragment (never sent to a server)", async () => {
  const tok = "a".repeat(64);
  assert.equal(AR.accmConfirmUrl("https://gfx-society.vercel.app/", tok), `https://gfx-society.vercel.app/system/join/confirm#token=${tok}`);
  assert.throws(() => AR.accmConfirmUrl("https://gfx-society.vercel.app", "x"));
});
await t("confirm landing (QA N1): GET never confirms or reads a token; POST button; no redirect target; no-referrer, noindex", async () => {
  const p = read("src/app/system/join/confirm/page.tsx");
  assert.ok(!/redirect\(|searchParams|rpc\(/.test(p), "GET render: no searchParams, no RPC, no redirect");
  assert.match(p, /referrer: "no-referrer"/);
  assert.match(p, /index: false/);
  assert.match(p, /ACCM_CONFIRM_MAIL_LIVE \? \(\s*<ConfirmForm/);
  const a = read("src/app/system/join/confirm/actions.ts");
  assert.match(a, /^"use server";/);
  assert.match(a, /rpc\("confirm_accm_email", \{ p_token: t \}\)/);
  assert.ok(!/console\.[a-z]+\([^)]*\b(t|token)\b[,)]/.test(a), "token never logged");
  const f = read("src/app/system/join/confirm/confirm-form.tsx");
  assert.match(f, /<form action=\{action\}/);
  assert.match(f, /type="submit"/);
  assert.match(f, /history\.replaceState\(null, "", window\.location\.pathname\)/);
  assert.match(f, /LOGIN_HREF = "\/login\?next=%2Fsystem%2Fjoin%2Fconfirm"/);
  const cfg = read("next.config.ts");
  const route = cfg.slice(cfg.indexOf('source: "/system/join/confirm"'), cfg.indexOf("],", cfg.indexOf('source: "/system/join/confirm"')));
  assert.ok(route.includes('{ key: "Referrer-Policy", value: "no-referrer" }') && route.includes('{ key: "X-Robots-Tag", value: "noindex, nofollow" }'), "confirm route: no-referrer + X-Robots-Tag noindex, nofollow");
  assert.match(p, /robots: \{ index: false, follow: false \}/);
});
await t("confirmAccmEmail: flag off / bad token -> invalid with no call; login required; neutral invalid", async () => {
  const calls = [];
  const deps = (o = {}) => ({ loggedIn: async () => { calls.push("user"); return o.user ?? true; }, confirm: async () => { calls.push("rpc"); return "rpc" in o ? o.rpc : "confirmed"; } });
  const tok = "b".repeat(64);
  assert.equal(await AR.confirmAccmEmail(deps(), tok, false), "invalid"); assert.deepEqual(calls, []);
  assert.equal(await AR.confirmAccmEmail(deps(), "x", true), "invalid"); assert.deepEqual(calls, []);
  assert.equal(await AR.confirmAccmEmail(deps({ user: false }), tok, true), "login_required");
  assert.equal(await AR.confirmAccmEmail(deps(), tok, true), "confirmed");
  for (const rpc of ["invalid", null, "weird"]) assert.equal(await AR.confirmAccmEmail(deps({ rpc }), tok, true), "invalid");
  assert.equal(AR.ACCM_CONFIRM_MAIL_LIVE, true, "go-live: the default is the live path (flag-off path above stays covered by injection)");
});

// ---- J4 template ----
await t("J4 template exact (To/Subject/Body) and Copy text", async () => {
  assert.equal(TRANSFER_TEMPLATE.to, "csse@accmfx.com, roselle@accmfx.com");
  assert.equal(TRANSFER_TEMPLATE.subject, "For Transfer IB");
  assert.equal(TRANSFER_TEMPLATE.body, "Hi, please transfer my account to IB goldfx.society@gmail.com\n\nThank you.");
  assert.equal(TRANSFER_TEMPLATE_TEXT, "To: csse@accmfx.com, roselle@accmfx.com\nSubject: For Transfer IB\n\nHi, please transfer my account to IB goldfx.society@gmail.com\n\nThank you.");
});
await t("J4 mailto href exact and decodes to the same template", async () => {
  assert.equal(TRANSFER_TEMPLATE.mailto, "mailto:csse@accmfx.com,roselle@accmfx.com?subject=For%20Transfer%20IB&body=Hi%2C%20please%20transfer%20my%20account%20to%20IB%20goldfx.society%40gmail.com%0A%0AThank%20you.");
  const u = new URL(TRANSFER_TEMPLATE.mailto);
  assert.equal(u.pathname, "csse@accmfx.com,roselle@accmfx.com");
  assert.equal(u.searchParams.get("subject"), TRANSFER_TEMPLATE.subject);
  assert.equal(u.searchParams.get("body"), TRANSFER_TEMPLATE.body);
});
await t("J4 UI: expander (aria-expanded) or always open (expanded); Copy + mailto outline unless goldMailto; aria-live Copied", async () => {
  const j = read("src/app/system/join/transfer-help.tsx");
  assert.match(j, /aria-expanded=\{open\}/);
  assert.match(j, /const open = expanded \|\| toggled;/);
  assert.match(j, /\{!expanded && \(\s*<button/, "expanded: no toggle");
  assert.match(j, /aria-live="polite"/);
  assert.equal(j.match(/variant: "outline"/g)?.length, 2);
  assert.equal(j.match(/variant: "default"/g)?.length, 1, "gold mailto only behind goldMailto");
  assert.match(j, /\{goldMailto && \(\s*<a href=\{TPL\.mailto\} className=\{cn\(buttonVariants\(\{ variant: "default" \}\)/);
  assert.match(j, /\{!goldMailto && \(\s*<a href=\{TPL\.mailto\} className=\{cn\(buttonVariants\(\{ variant: "outline" \}\)/);
  assert.ok(!/<Button\b/.test(j));
  assert.ok(!/accmHref|AccmLink|cents account|Open ACCM/i.test(j), "no account-opening CTA");
  assert.match(j, /T\.clause54/); assert.match(j, /T\.timing/);
});

// ---- copy rules ----
const ALL = JSON.stringify([REQUEST_COPY, REQUEST_COPY_EN, TRANSFER_COPY, TRANSFER_COPY_EN, JOIN_SYSTEM_CTA]) + REQUEST_COPY.activeRequest("x", "y") + REQUEST_COPY_EN.activeRequest("x", "y");
await t("copy rules: no VIP / PDE / income / profit / win-rate / guarantee / free bot / demo first / deposit requirement", async () => {
  for (const re of [/\bVIP\b/i, /\bPDE\b/, /win[- ]?rate/i, /\bprofit/i, /\bincome\b/i, /free bot/i, /demo first/i, /guarantee/i, /minimum deposit|min deposit/i]) assert.ok(!re.test(ALL), String(re));
});
await t("waiting copy makes no timing promise (no same-day, no date, no cadence)", async () => {
  assert.ok(!/same[- ]day|today|ngayon|within \d+ (hour|day)|24 ?h|oras/i.test(ALL));
  const waiting = [REQUEST_COPY, REQUEST_COPY_EN].flatMap((c) => [c.intro, c.submittedPending, c.confirmedLanding, c.activeRequest("x")])
    .concat([TRANSFER_COPY.step2, TRANSFER_COPY_EN.step2]);
  for (const s of waiting) assert.ok(!/1st of the month|every 1st|bawat 1|monthly|Dec 1|buwan/i.test(s), s);
});
await t("no transfer-timing promise; no deletion promise; consent says data is saved", async () => {
  assert.match(TRANSFER_COPY.timing, /Hindi namin ma-promise/);
  assert.ok(!/30 days|30-day|auto-delete|expire/i.test(REQUEST_COPY.consent + REQUEST_COPY_EN.consent));
  assert.match(REQUEST_COPY.consent, /mag-email sa goldfx\.society@gmail\.com/);
  // Privacy v1.6: new consents store request-v2 (cadence wording only); the Sprint 3 migration accepts v1 + v2.
  assert.equal(REQUEST_CONSENT_VERSION, "request-v2");
  assert.match(read("supabase/migrations/20261111130000_accm_confirm_mailer.sql"), /p_consent_version is distinct from 'request-v1'/, "live body (history)");
  assert.match(read("supabase/migrations/20261115120000_explorer_linked_tiers.sql"), /if p_consent_version is null or p_consent_version not in \('request-v1', 'request-v2'\) then/);
});
await t("request-v2 consent: same data + purpose as request-v1, cadence from the Privacy v1.6 line (no 'monthly update')", async () => {
  assert.equal(REQUEST_COPY.consent, "Pumapayag ako na i-check ng GFX Society ang email(s) na ito sa ACCM member data sa bawat import (puwede anytime, kasama ang existing monthly refresh). Email at IB name lang ang sine-save namin, para i-check ang membership sa bawat import. Kung gusto mong burahin ang data na ito, mag-email sa goldfx.society@gmail.com.");
  assert.equal(REQUEST_COPY_EN.consent, "I agree that GFX Society may check these email(s) against ACCM member data at each import (this can happen any time, including the existing monthly refresh). We only save the email(s) and IB name, so we can check membership at each import. To ask us to delete this data, email goldfx.society@gmail.com.");
  for (const c of [REQUEST_COPY.consent, REQUEST_COPY_EN.consent]) assert.ok(!/monthly update|bawat refresh|each refresh/.test(c), c);
  assert.ok(!/User ID|account ID/i.test(REQUEST_COPY.consent + REQUEST_COPY_EN.consent));
});
await t("spec copy verbatim (spot checks)", async () => {
  assert.equal(REQUEST_COPY.openLink, "Hindi pa naka-verify? I-request dito.");
  assert.equal(REQUEST_COPY.submit, "I-submit ang request");
  assert.equal(REQUEST_COPY.rateLimited, "Medyo marami nang tries. Maghintay muna nang kaunti, tapos subukan ulit.");
  assert.equal(TRANSFER_COPY.link, "Naka-register ka na sa ACCM pero sa ibang IB?");
  assert.equal(TRANSFER_COPY.caption, "Template mula sa GFX team. I-copy o i-open as is.");
  assert.ok(!JSON.stringify([TRANSFER_COPY, TRANSFER_COPY_EN]).includes("Jarvis"), "no internal bot names in public J4 copy (TL + EN)");
  assert.equal(JOIN_SYSTEM_CTA, "Join the Trading System");
});

// ---- join page / form structure ----
await t("request form: hidden when logged out (page has no form), 16px inputs, labels, aria-describedby, role=status, one gold", async () => {
  const f = read("src/app/system/join/join-form.tsx");
  const page = read("src/app/system/join/page.tsx") + read("src/app/system/join/join-view.tsx");
  assert.ok(!page.includes("RequestForm") && !page.includes("submitAccessRequest"));
  assert.match(f, /role="status"/);
  assert.match(f, /aria-describedby=\{consentErr \? "ar-consent-err" : undefined\}/);
  assert.match(f, /aria-expanded=\{formOpen\}/);
  assert.match(f, /\{ACCM_CONFIRM_MAIL_LIVE && \(/, "ACCM email field only when the mailer is live");
  assert.match(f, /showForm = noMatch && !submitted && \(formOpen \|\| !active\)/, "no_match opens the request form right away (spec §2 E)");
  assert.match(f, /showVerify = !\(noMatch && \(showForm \|\| active \|\| submitted\)\)/, "verify gold hidden once the request form is open");
  assert.match(f, /<TransferHelp lang=\{lang\} expanded \/>/, "Transfer visible (expanded) on no_match, outline mailto");
  assert.match(f, /\{submitted \? \(\s*<UuDiscordMutedLink page="join"/, "submitted: muted Discord link");
  assert.ok(!/IB_DISCLOSURE|Partner broker/.test(f), "no partner line inside the form (page footer has it once)");
  assert.equal(page.match(/SYSTEM_COPY\.risk/g)?.length, 1);
});

// ---- /accm + /broker (PH + EN share one layout each, simplicity spec v2): one gold CTA "Join the Trading System" ----
const { ACCM_COPY, ACCM_COPY_EN } = await import("../src/content/accm-guide.ts");
const { BROKER_COPY, BROKER_COPY_EN } = await import("../src/content/broker-guide.ts");
{
  const file = "src/app/broker/broker-guide.tsx";
  await t(`${file}: exactly one gold CTA -> the join door; account buttons outline; disclosures kept`, async () => {
    const src = read(file);
    assert.equal(src.match(/variant: "default"/g)?.length, 1, "one gold");
    assert.match(src, /<Link href=\{c\.joinHref\} className=\{cn\(buttonVariants\(\{ variant: "default" \}\), "h-11 w-full"\)\}>\s*\{JOIN_SYSTEM_CTA\}/);
    assert.ok(!src.includes("DiscordApplyLink"), "/broker: Discord helper dropped (spec §3)");
    assert.match(src, /\{join\.intro\}[\s\S]*\{underCta\}/);
    assert.ok(!/\bVIP\b|\bPDE\b/.test(src));
  });
}
await t("join doors: /accm 'Meron na' + 'Tapos na' go to Verify with next=/academy (PH + EN); /broker unchanged", async () => {
  assert.equal(ACCM_COPY.joinHref, "/system/join?next=%2Facademy"); assert.equal(BROKER_COPY.joinHref, "/system/join");
  assert.equal(ACCM_COPY_EN.joinHref, "/en/system/join?next=%2Facademy"); assert.equal(BROKER_COPY_EN.joinHref, "/en/system/join");
});
await t("/accm (AC3/AC4): one gold per step; fork gold -> ?step=register; register gold = AccmLink, no checkbox; liveUrl null fallback", async () => {
  const g = read("src/app/accm/accm-guide.tsx");
  assert.equal(g.match(/className=\{gold\}/g)?.length, 2, "fork gold + register gold (exclusive steps)");
  assert.match(g, /<Link href=\{`\$\{c\.path\}\?step=register`\} className=\{gold\}>\{c\.fork\.register\}<\/Link>/);
  assert.match(g, /<Link href=\{c\.joinHref\} className=\{outline\}>\{c\.fork\.have\}<\/Link>/);
  assert.match(g, /<AccmLink href=\{liveUrl\} className=\{gold\}>\{r\.cta\}<\/AccmLink>\s*\) : \(\s*<p[^>]*>\{r\.unavailable\}/);
  assert.match(g, /<TransferHelp lang=\{lang\} expanded goldMailto \/>/, "transfer step: mailto is that step's one gold");
  assert.ok(!/type="checkbox"|AccmSelfCheck|disabled=/.test(g + read("src/app/accm/code-chip.tsx")), "no 5-tick self-check gate");
  assert.ok(!/href="\/academy|academyHref/.test(g), "no /academy link on /accm");
  assert.equal(ACCM_COPY.register.noDeposit, "Walang minimum deposit para ma-verify sa GFX.");
  assert.equal(ACCM_COPY_EN.register.noDeposit, "No minimum deposit to get verified with GFX.");
});
await t("/broker: account CTA outline with IbDisclosureShort right under it", async () => {
  const p = read("src/app/broker/broker-guide.tsx");
  assert.match(p, /variant: "outline" \}\), "h-12 w-full text-base"\)\}>\s*\{c\.openCta\}\s*<\/AccmLink>\s*<IbDisclosureShort text=\{c\.ib\} \/>/);
  assert.equal(BROKER_COPY.openCta, "Open ACCM Cents Account →"); assert.equal(BROKER_COPY_EN.openCta, "Open ACCM Cents Account →");
});

// ---- privacy + F2 ----
await t("privacy: request-data line (TL + EN), no deletion promise for requests, no stale email-code login", async () => {
  const p = read("src/content/legal/privacy-notice.md");
  assert.ok(p.includes("Kung mag-request ka ng access, sine-save namin ang Academy email mo at IB name (kung binigay) para i-check sa ACCM member data sa bawat monthly update. Hindi namin ito auto-dine-delete. Kung gusto mong burahin ang data na ito, mag-email sa goldfx.society@gmail.com."));
  assert.ok(p.includes("We don't delete this data automatically. To ask us to delete it, email goldfx.society@gmail.com."));
  const sec = p.slice(p.indexOf("### Members area verification"), p.indexOf("### Website analytics"));
  assert.ok(!/6-digit|walang password|passwordless|code request log|Email-code login/i.test(sec), "members section describes Academy login");
  assert.match(sec, /normal Academy account mo \(email \+ password\)/);
  assert.match(p, /Version: 1\.4/);
  // v1.4 is kept as history and is what /privacy serves again on rollback (flag false): no ACCM-email promise in it.
  assert.ok(!/ACCM email|Different ACCM email|confirmation link we send/i.test(p), "no ACCM-email confirm copy while mailer is off");
  assert.ok(p.includes("The Universe Unlimited Discord is a partner community for members who registered with ACCM through our link. To join, use the invite on this site and complete verification in the server (#verify). There is no site join form."));
  assert.ok(!/Discord community namin|admins of our Discord community|Discord server namin|### Discord community join application/.test(p), "rollback summary/§2 is partner community, not a site join form");
});
await t("privacy page: live flag serves v1.6; v1.5 kept as history; v1.4 stays only as the rollback fallback", async () => {
  assert.match(read("src/app/privacy/page.tsx"), /const PRIVACY_FILE = ACCM_CONFIRM_MAIL_LIVE \? "privacy-notice-v1\.6\.md" : "privacy-notice\.md";/);
  assert.equal(AR.ACCM_CONFIRM_MAIL_LIVE, true);
  assert.match(read("src/content/legal/privacy-notice-v1.5.md"), /^Last updated: 11 Nov 2026 · Version: 1\.5$/m);
  // ACCM-first gate (Design, PR85): live notice bumped in place (filename kept, same pattern as v1.7); rollback file too.
  assert.match(read("src/content/legal/privacy-notice-v1.6.md"), /^Last updated: 29 Nov 2026 · Version: 1\.8$/m);
  assert.match(read("src/content/legal/privacy-notice.md"), /^Last updated: 29 Nov 2026 · Version: 1\.4\.2$/m);
});
await t("privacy v1.6: spec §3 request line verbatim (TL), EN equivalent, no 'monthly update' for requests, no User ID", async () => {
  const p = read("src/content/legal/privacy-notice-v1.6.md");
  assert.ok(p.includes("Kung mag-request ka ng access, sine-save namin ang Academy email mo, ACCM email (kung binigay), at IB name (kung binigay) para i-check sa ACCM member data sa bawat import (puwede anytime, kasama ang existing monthly refresh). Hindi namin ito auto-dine-delete. Kung gusto mong burahin ang data na ito, mag-email sa goldfx.society@gmail.com."));
  assert.ok(p.includes("so we can check them against ACCM member data at each import (this can happen any time, including the existing monthly refresh). We don't delete this data automatically."));
  assert.match(p, /\*\*What changed in v1\.7 \(22 Nov 2026\):\*\*/);
  assert.match(p, /\*\*What changed in v1\.6 \(15 Nov 2026\):\*\*/);
  assert.ok(p.includes("The Universe Unlimited Discord is a partner community for members who registered with ACCM through our link. To join, use the invite on this site and complete verification in the server (#verify). There is no site join form."));
  assert.ok(!/Discord community namin|admins of our Discord community|Discord server namin|### Discord community join application/.test(p), "live summary/§2 is partner community, not a site join form");
  assert.match(p, /\*\*What changed in v1\.8 \(29 Nov 2026\):\*\* the GFX Academy \(lessons, Gold Reset and your progress pages\) is now for members registered with ACCM through our link\./);
  assert.ok(p.indexOf("What changed in v1.8") < p.indexOf("What changed in v1.7") && p.indexOf("What changed in v1.7") < p.indexOf("What changed in v1.6") && p.indexOf("What changed in v1.6") < p.indexOf("What changed in v1.5"), "newest change note first");
  assert.ok(!/monthly update/.test(p), "no 'monthly update' cadence left");
  const req = p.split("\n").find((l) => l.startsWith("- **Access request (optional):**"));
  assert.ok(req && !/User ID/i.test(req), "no ACCM User ID on the request line (spec §3)");
});
await t("F2: no stale member_code_reserve comment in admin.ts", async () => {
  assert.ok(!read("src/lib/supabase/admin.ts").includes("member_code_reserve"));
});

console.log(`ALL PASS access request (${n})`);
