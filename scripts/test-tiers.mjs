// Tier gating. ACCM-first gate (accm-first-gate-spec.md v2) supersedes Sprint 3: Explorer opens nothing beyond the
// gate (Gold Reset included); Linked opens the Academy, /training and all three courses. Pure logic + source guards, no network, no secrets.
// The DB side of the same rules (has_course_access / my_payment_info / RLS) is in scripts/qa/pglite-explorer-linked-tiers.mjs.
// Run: node --experimental-strip-types --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/test-tiers.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const T = await import(path.join(root, "src/lib/members/tier.ts"));
const { memberCourseState, showMembersNav } = await import(path.join(root, "src/lib/training/member-surface.ts"));
let n = 0;
const t = async (name, fn) => { await fn(); n++; console.log("PASS", name); };

const GR = "gold-reset", SB = "gold-strategy-basics", AS = "gold-advanced-setups";
const explorer = { loggedIn: true, confirmed: true, membership: "none", consented: true };
const linked = (m = "active") => ({ loggedIn: true, confirmed: true, membership: m, consented: false });

await t("tierFrom: guest / explorer / linked", () => {
  assert.equal(T.tierFrom({ loggedIn: false, confirmed: false, membership: "none" }), "guest");
  assert.equal(T.tierFrom({ loggedIn: true, confirmed: false, membership: "none" }), "guest");
  assert.equal(T.tierFrom({ loggedIn: true, confirmed: true, membership: "none" }), "explorer");
  assert.equal(T.tierFrom({ loggedIn: true, confirmed: true, membership: "active" }), "linked");
  assert.equal(T.tierFrom({ loggedIn: true, confirmed: true, membership: "grace" }), "linked");
});
// ACCM-first gate (accm-first-gate-spec.md v2 §1): Academy, Gold Reset, /training and every course are Linked-only.
const guest = { loggedIn: false, confirmed: false, membership: "none" };
const unconfirmed = { loggedIn: true, confirmed: false, membership: "none" };
await t("AC6/AC8: guest, unconfirmed and Explorer (consented or not, pending or not) are locked out of every course incl. Gold Reset", () => {
  for (const who of [guest, unconfirmed, explorer, { ...explorer, consented: false }])
    for (const slug of [GR, SB, AS]) assert.equal(T.courseRouteAccess(who), "locked", `${JSON.stringify(who)} ${slug}`);
});
await t("Linked (active + grace) can open all three courses, /training and the Academy", () => {
  for (const m of ["active", "grace"]) {
    assert.equal(T.courseRouteAccess(linked(m)), "allow", m);
    assert.equal(T.trainingRouteAccess(linked(m)), "allow", m);
    assert.equal(T.academyRouteAccess(linked(m)), "allow", m);
  }
});
await t("/training + Academy: guest, unconfirmed and Explorer are locked", () => {
  for (const who of [guest, unconfirmed, explorer]) {
    assert.equal(T.trainingRouteAccess(who), "locked");
    assert.equal(T.academyRouteAccess(who), "locked");
  }
});
await t("EXPLORER_COURSES is empty: Explorer tier gets nothing beyond the gate", () => {
  assert.deepEqual([...T.EXPLORER_COURSES], []);
  for (const s of [GR, SB, AS, ""]) assert.equal(T.isExplorerCourse(s), false, s);
});
await t("AC6/AC10: isLockedPath covers every locked route in spec §1; open routes stay open", () => {
  const locked = ["/academy", "/academy/", "/academy/foundations", "/academy/foundations/what-is-the-financial-market", "/academy/gold-starter",
    "/en/academy/gold-starter", "/start", "/diagnostic", "/diagnostic/abc", "/diagnostic/abc/results", "/learning", "/dashboard",
    "/dashboard/competency/risk", "/training", "/training/", "/courses/gold-reset", "/courses/gold-reset/l1", "/courses/gold-reset/capstone",
    "/courses/gold-strategy-basics/pay"];
  for (const p of locked) assert.equal(T.isLockedPath(p), true, p);
  const open = ["/", "/accm", "/en/accm", "/system/join", "/en/system/join", "/broker", "/en/broker", "/privacy", "/terms", "/risk",
    "/disclosure", "/resources", "/courses", "/locked", "/login", "/signup", "/community", "/account", "/academyx", "/en/academy"];
  for (const p of open) assert.equal(T.isLockedPath(p), false, p);
});
await t("AC15: lockedRewritePath keeps the path as next; EN Gold Starter adds lang=en", () => {
  assert.equal(T.lockedRewritePath("/academy/foundations"), "/locked?next=%2Facademy%2Ffoundations");
  assert.equal(T.lockedRewritePath("/en/academy/gold-starter"), "/locked?next=%2Fen%2Facademy%2Fgold-starter&lang=en");
});
await t("homeGold: exactly one gold; Explorer gets the outline Link unless the gold is Link", () => {
  assert.deepEqual(T.homeGold({ tier: "explorer", action: "lesson" }), { gold: { kind: "lesson" }, outlineLink: true });
  assert.deepEqual(T.homeGold({ tier: "explorer", action: "capstone" }), { gold: { kind: "finished" }, outlineLink: true });
  assert.deepEqual(T.homeGold({ tier: "explorer", action: "review" }), { gold: { kind: "link" }, outlineLink: false });
  assert.deepEqual(T.homeGold({ tier: "explorer", action: "empty" }), { gold: { kind: "link" }, outlineLink: false });
  assert.deepEqual(T.homeGold({ tier: "linked", action: "lesson" }), { gold: { kind: "lesson" }, outlineLink: false });
  assert.deepEqual(T.homeGold({ tier: "linked", action: "review" }), { gold: { kind: "finished" }, outlineLink: false });
  assert.deepEqual(T.homeGold({ tier: "linked", action: "empty" }), { gold: { kind: "none" }, outlineLink: false });
});
await t("memberCourseState: non-members only see the DB answer (S8 owner keeps a bought course); no Explorer nav", () => {
  for (const p of ["open", "closed", "locked", "pending", "rejected", "not_member"]) assert.equal(memberCourseState("none", p, 7, 0), "verify", p);
  assert.equal(memberCourseState("none", "approved", 7, 0), "owned", "S8 delisted owner");
  assert.equal(memberCourseState("active", "open", 7, 0), "not_owned");
  assert.equal(showMembersNav("none"), false); assert.equal(showMembersNav("active"), true); assert.equal(showMembersNav("grace"), true);
});
await t("source guards: proxy uses the tier rules; no User ID field; no 'FREE para sa verified members'; funding not gated", () => {
  const gate = read("src/lib/training/proxy-gate.ts");
  assert.doesNotMatch(gate, /my_join_state/);
  assert.match(gate, /const members = isLockedPath\(path\)/);
  assert.match(gate, /NextResponse\.rewrite\(new URL\(lockedRewritePath\(path\)/, "non-Linked -> rewrite (URL kept) to /locked");
  assert.match(gate, /X-Robots-Tag", "noindex"/);
  assert.match(gate, /courseRouteAccess\(\{ membership \}\)/);
  const files = ["src/app/system/join/join-form.tsx", "src/app/system/join/actions.ts", "src/content/access-request.ts", "src/content/members-gate.ts", "src/config/training.ts", "src/config/members-home.ts"];
  for (const f of files) {
    const s = read(f);
    assert.ok(!/FREE para sa verified members/i.test(s), f);
    assert.ok(!/accm_?user_?id|userId|"User ID"/i.test(s), `${f}: email-only matching, no User ID`);
  }
  for (const f of ["src/lib/members/tier.ts", "src/lib/members/tier-server.ts", "src/lib/training/proxy-gate.ts"]) assert.ok(!/deposit|funded|balance/i.test(read(f).replace(/Funding is never part of the gate[^\n]*/g, "")), `${f}: no funding gate`);
});

console.log(`ALL PASS tiers (${n})`);
