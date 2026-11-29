// Offline tests for the simplicity / UX sprint (design/trading-system/simplicity-review-spec.md v2 + Ben's decisions):
// one gold CTA per page (incl. /en/accm, /en/broker, /en/system/join), disclosures + risk line byte-identical to their
// sources on main, long /accm risk text inside the "Risk warning" expander, Signals card is a secondary UU invite (not gold),
// EN J4 caption, copy rules, docs G6/G7. No network, no Supabase, no env reads.
// Run: node --experimental-strip-types scripts/test-simplicity.mjs   (Node >= 22.15; needs `git` with the pre-sprint base commit)
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire, registerHooks } from "node:module";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const root = process.cwd();
const SRC = pathToFileURL(`${root}/src/`).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@/")) return { url: new URL(`${specifier.slice(2)}.ts`, SRC).href, shortCircuit: true };
    return next(specifier, context);
  },
});

let n = 0;
const t = async (name, fn) => { await fn(); n++; console.log("PASS", name); };
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
// "main" = the pre-sprint base (93117d5, main before PR #70): disclosures and risk texts must stay byte-identical to it.
const BASE_REF = "93117d5e1b0ca29efa00876b6ab2b48bca149701";
const main = (f) => execFileSync("git", ["show", `${BASE_REF}:${f}`], { cwd: root, encoding: "utf8" });
const golds = (s) => s.match(/variant: (?:[^,}"]*\? )?"default"/g)?.length ?? 0;
// JSX text as rendered: collapse whitespace runs, decode the two entities used in these files.
const jsxText = (s) => s.replace(/\s+/g, " ").replace(/&apos;/g, "'").replace(/&amp;/g, "&").trim();
const UU_IB_CHOICE = "The Universe Unlimited Discord is a partner community for members who registered with ACCM through our link.";
const OLD_IB_CHOICE = "Our Discord community is for members who registered with ACCM through our link.";
const withLegacyIbChoice = (s) => s.replaceAll(UU_IB_CHOICE, OLD_IB_CHOICE);
// ACCM-first gate spec v2 §3 (Ben D4): IB disclosure §5 rewritten. Map the new §5 back to the UU-cutover §5 for byte checks.
const GATE_S5 = `<strong>5. Your choice.</strong> GFX Academy, Gold Reset, and the Trading System are for members registered
        with ACCM through our link. You are never required to deposit to be a member. The Universe Unlimited Discord is a
        partner community for those members.`;
const UU_S5 = `<strong>5. Your choice.</strong> You never need a broker account or our
        links to use GFX education. ${UU_IB_CHOICE}`;
const preGateS5 = (s) => s.replace(GATE_S5, UU_S5);

const { RISK_LINE, RISK_LINE_EN_SHORT } = await import("../src/config/training.ts");
const { IB_DISCLOSURE_TEXT, IB_DISCLOSURE_TEXT_EN, NEUTRAL_LICENSING_TEXT } = await import("../src/config/partners.ts");
const { ACCM_COPY, ACCM_COPY_EN, CODE_CHIP_UI } = await import("../src/content/accm-guide.ts");
const { HOME_HERO } = await import("../src/content/home.ts");
const { LOCKED_COPY } = await import("../src/content/locked.ts");
const { BROKER_COPY, BROKER_COPY_EN } = await import("../src/content/broker-guide.ts");
const { JOIN_COPY, JOIN_COPY_EN, SYSTEM_COPY, SYSTEM_UNDER_CTA_EN } = await import("../src/content/members-gate.ts");
const { TRANSFER_COPY, TRANSFER_COPY_EN, REQUEST_COPY, REQUEST_COPY_EN, JOIN_SYSTEM_CTA, OPEN_SYSTEM_CTA, OPEN_SYSTEM_CTA_EN, OPEN_SYSTEM_HREF } = await import("../src/content/access-request.ts");
const { ME } = await import("../src/config/members-home.ts");
const { INCLUDED_NOTE, COMING_LATER_COURSE_NOTE, COURSES_LEDE } = await import("../src/config/training.ts");
const { MEMBERS_ONLY_HINT, SYSTEM_ROWS_SUMMARY } = await import("../src/content/members-gate.ts");
const ACCM_BRIDGE_DISCLOSURE_SRC = main("src/components/academy/accm-bridge.tsx").match(/export const ACCM_BRIDGE_DISCLOSURE =\s*`[^`]+`;/)[0];
const { joinPath, joinLoginPath, joinSignupPath, joinBaseFrom, memberNext, MEMBERS_HOME } = await import("../src/lib/members/routes.ts");

// ---- one gold per page (source: page + the layout/components it renders) ----
// Funnel simplify v3: "/" and "/en" have two exclusive hero branches (Linked "Ituloy →" vs Register gold in AccmCtaPair).
// /accm 308s to the landing. Transfer's one gold mailto lives in TransferHelp behind goldMailto.
const GOLD_EXPECT = { "/": 2, "/en": 2 };
const PAGES = {
  "/": ["src/app/page.tsx", "src/components/landing/cta-pair.tsx"],
  "/en": ["src/app/en/page.tsx", "src/components/landing/cta-pair.tsx"],
  "/academy": ["src/app/academy/page.tsx", "src/components/academy/accm-bridge.tsx"],
  "/start": ["src/app/start/page.tsx"],
  "/community": ["src/app/community/page.tsx"],
  "/accm/transfer + /en/accm/transfer": ["src/app/accm/transfer/page.tsx", "src/app/en/accm/transfer/page.tsx", "src/components/landing/transfer-page.tsx", "src/app/system/join/transfer-help.tsx"],
  "/locked": ["src/app/locked/page.tsx", "src/components/landing/cta-pair.tsx"],
  "/broker + /en/broker": ["src/app/broker/page.tsx", "src/app/en/broker/page.tsx", "src/app/broker/broker-guide.tsx"],
};
await t("/accm and /en/accm 308 to the landings; transfer has one gold mailto", async () => {
  assert.match(read("src/app/accm/page.tsx"), /permanentRedirect\("\/"\)/);
  assert.match(read("src/app/en/accm/page.tsx"), /permanentRedirect\("\/en"\)/);
  assert.match(read("next.config.ts"), /source: "\/accm", destination: "\/", permanent: true/);
  assert.match(read("next.config.ts"), /source: "\/en\/accm", destination: "\/en", permanent: true/);
  assert.equal(read("src/app/system/join/transfer-help.tsx").match(/variant: "default"/g)?.length, 1);
});
for (const [route, files] of Object.entries(PAGES)) {
  await t(`${route}: exactly one gold (variant "default") CTA`, async () => {
    const src = files.map(read).join("\n");
    assert.equal(golds(src), GOLD_EXPECT[route] ?? 1, route);
    assert.ok(!/<Button\b/.test(src), "no shadcn <Button> (defaults to gold)");
  });
}
await t("Funnel simplify public golds: home + /locked use AccmCtaPair (Register gold, Transfer outline); start = Lesson 1; bridge + community = Join", async () => {
  const home = read("src/app/page.tsx");
  assert.match(home, /<GuestLanding lang="tl" \/>/);
  assert.equal(HOME_HERO.gold, "Wala pa akong ACCM, mag-register");
  assert.ok(!/FIRST_LESSON_PATH|href="\/academy|href="\/start|Start Lesson 1/.test(home), "AC1: no /academy or Lesson 1 link on home");
  assert.match(read("src/app/locked/page.tsx"), /<AccmCtaPair lang=\{en \? "en" : "tl"\} registerHref=\{registerHref\} transferHref=\{transferHref\} \/>/);
  assert.equal(LOCKED_COPY.tl.gold, HOME_HERO.gold);
  // /academy is Linked only: the bridge gold opens the member home (Design, PR85).
  assert.match(read("src/components/academy/accm-bridge.tsx"), /<Link href=\{OPEN_SYSTEM_HREF\} className=\{cn\(buttonVariants\(\{ variant: "default" \}\)[^>]*>\s*\{OPEN_SYSTEM_CTA\}/);
  assert.match(read("src/app/academy/page.tsx"), /variant: "outline" \}\), "h-12 w-full text-base"\)\}>\s*Start here →/);
  assert.match(read("src/app/start/page.tsx"), /variant: s\.n === 1 \? "default" : "outline"/);
  assert.match(read("src/app/community/page.tsx"), /<Link href="\/system\/join" className=\{cn\(buttonVariants\(\{ variant: "default" \}\)[^>]*>\s*\{JOIN_SYSTEM_CTA\}/);
  assert.equal(JOIN_SYSTEM_CTA, "Join the Trading System");
});
await t("/system/join + /en/system/join: one gold at a time (login CTA logged out; Verify / Submit logged in)", async () => {
  const view = read("src/app/system/join/join-view.tsx");
  assert.equal(golds(view), 1, "logged-out login CTA");
  assert.ok(!/<Button\b/.test(view));
  const form = read("src/app/system/join/join-form.tsx");
  assert.equal(form.match(/<Button\b/g)?.length, 2, "Verify + Submit");
  assert.match(form, /showVerify = !\(noMatch && \(showForm \|\| active \|\| submitted\)\)/, "Submit only shows when Verify is hidden");
  assert.equal(golds(form), 0);
  for (const p of ["src/app/system/join/page.tsx", "src/app/en/system/join/page.tsx"]) assert.match(read(p), /<JoinView lang="(tl|en)"/, p);
});
await t("member home: one gold (Ituloy →), two exclusive branches", async () => {
  const tr = read("src/app/training/page.tsx");
  // One gold class, used by exclusive branches of one ternary on homeGold().gold.kind (lesson / finished / link).
  // The outline Link is never gold. Gold Reset is not gated on join-v2 consent.
  assert.equal(golds(tr), 1, "one gold class");
  assert.match(tr, /gold\.kind === "lesson"[\s\S]*?\) : gold\.kind === "finished"[\s\S]*?\) : gold\.kind === "link" \?[\s\S]*?\) : null/);
  assert.doesNotMatch(tr, /gold\.kind === "consent"/);
  assert.match(tr, /variant: "outline"[\s\S]*?\{H\.linkCta\}/, "Link button is outline");
  assert.equal(ME.heroCta, "Ituloy →");
});

await t("home (AC1): ACCM H1 (approved exception), IB + licensing under the CTA pair, merged risk line on the guest footer; <title> has no ACCM", async () => {
  const home = read("src/app/page.tsx");
  const landing = read("src/components/landing/guest-landing.tsx");
  assert.ok(!/<Button\b/.test(home));
  assert.equal(HOME_HERO.h1, "Live gold trading kasama si Ben — mag-register sa ACCM under GFX.");
  assert.match(home, /title: \{ absolute: LANDING_TITLE \}/);
  assert.match(read("src/content/landing.ts"), /LANDING_TITLE = "GFX Trading System — live gold trading, step by step"/);
  assert.ok(!/ACCM/.test("GFX Trading System — live gold trading, step by step"), "<title> has no ACCM");
  assert.match(landing, /\{lang === "en" \? MERGED_RISK_LINE_EN : MERGED_RISK_LINE\}/);
  const footer = home.match(/<footer\b[^>]*data-testid="home-footer"[^>]*>([\s\S]*?)<\/footer>/)?.[1];
  assert.match(footer, /\{RISK_LINE\}/);
  assert.ok(!/buttonVariants|<Link\b|<a\b|IbDisclosureShort/.test(footer), "linked footer has no button, link or second IB line");
  const lines = read("src/components/funnel/gate-lines.tsx");
  assert.match(lines, /<p>\{en \? IB_DISCLOSURE_TEXT_EN : IB_DISCLOSURE_TEXT\}<\/p>\s*<p>\{NEUTRAL_LICENSING_TEXT\}<\/p>/, "byte-identical constants");
  assert.equal(IB_DISCLOSURE_TEXT, "Partner broker ng GFX ang ACCM.");
});
// ---- QA P1-1 (39b865e) + P2-1 (bfd965d, PR55 rule): every public page with the gold Join, an ACCM CTA or an IB line
// shows the 1% sentence ("Max 1% risk per trade", case-sensitive as in QA's audit) exactly once and the education line
// (/Education (lang|only),? (not|hindi) financial advice/i) exactly once. Counted over the page's source literals
// (comments stripped) plus each render of a shared constant. The shared RISK_LINE is required except where noted.
const RISK_RE = /Max 1% risk per trade/g;
const EDU_RE = /Education (?:lang|only),? (?:not|hindi) financial advice/gi;
const stripC = (src) => src.replace(/\{\/\*[\s\S]*?\*\/\}|\/\*[\s\S]*?\*\/|^\s*\/\/.*$|([^:"'`])\/\/[^"'`\n]*$/gm, "$1");
const count = (txt, re) => txt.match(re)?.length ?? 0;
const RISK_PAGES = [
  // route, page source files, rendered-text extras, regex for shared-line render sites (null = not required, with reason)
  { route: "/", files: ["src/app/page.tsx"], shared: /\{RISK_LINE\}/g },
  { route: "/community", files: ["src/app/community/page.tsx"], shared: /\{RISK_LINE\}/g },
  { route: "/start", files: ["src/app/start/page.tsx"], shared: /\{RISK_LINE\}/g },
  { route: "/academy", files: ["src/app/academy/page.tsx", "src/components/academy/accm-bridge.tsx"], shared: /\{RISK_LINE\}/g },
  { route: "/resources", files: ["src/app/resources/page.tsx"], shared: /\{RISK_LINE\}/g },
  { route: "/go/<code>", files: ["src/app/go/[code]/page.tsx"], shared: /\{RISK_LINE\}/g },
  { route: "/system/join", files: ["src/app/system/join/join-view.tsx"], extra: () => "", shared: /SYSTEM_COPY\.risk\}/g },
  // Design (pr70-review): the long risk box sits under the CTA; no second short line. The box carries both once.
  { route: "/broker", files: ["src/app/broker/broker-guide.tsx"], extra: () => Object.values(BROKER_COPY).filter((v) => typeof v === "string").join("\n"), shared: null },
  { route: "/en/broker", files: ["src/app/broker/broker-guide.tsx"], extra: () => Object.values(BROKER_COPY_EN).filter((v) => typeof v === "string").join("\n"), shared: null },
  // Has its own 1% line (local RISK_LINE) and the Disclaimer's education line; adding the shared line would double both.
  { route: "/academy/gold-starter", files: ["src/app/academy/gold-starter/page.tsx"], shared: null },
  // Follow-up PR (P2.6): /system renders SYSTEM_COPY.risk (=== RISK_LINE); /courses gets it from MembersFooter.
  { route: "/system", files: ["src/app/system/page.tsx"], extra: () => Object.values(SYSTEM_COPY).filter((v) => typeof v === "string").join("\n"), shared: null },
  { route: "/courses", files: ["src/app/courses/page.tsx", "src/components/training/members-footer.tsx"], extra: () => [INCLUDED_NOTE, COMING_LATER_COURSE_NOTE].join("\n"), shared: /\{RISK_LINE\}/g },
  // Variant B (en-gold-starter-risk-fix.md §1): one 1% sentence via RISK_LINE_EN, one NFA line in the Disclaimer.
  { route: "/en/academy/gold-starter", files: ["src/app/en/academy/gold-starter/page.tsx", "src/content/en-gold-starter.tsx"], shared: null },
];
for (const pg of RISK_PAGES) {
  await t(`${pg.route}: "Max 1% risk per trade" once, "not financial advice" once${pg.shared ? ", shared RISK_LINE rendered" : ""}`, async () => {
    const src = stripC(pg.files.map(read).join("\n"));
    const sharedN = pg.shared ? count(src, pg.shared) : 0;
    const txt = src + "\n" + (pg.extra?.() ?? "");
    const risk = count(txt, RISK_RE) + sharedN, edu = count(txt, EDU_RE) + sharedN;
    assert.equal(risk, 1, `${pg.route}: 1% sentence count`);
    assert.equal(edu, 1, `${pg.route}: education line count`);
    if (pg.shared) {
      assert.equal(sharedN, 1, "shared line rendered once");
      assert.ok(/SYSTEM_COPY\.risk/.test(src) || /import \{[^}]*\bRISK_LINE\b[^}]*\} from "@\/config\/training";/.test(src), "RISK_LINE imported, not retyped");
      assert.ok(!src.includes(RISK_LINE), "not retyped as a literal");
    }
  });
}
await t("landing + transfer: merged risk line verbatim on the guest landing; transfer uses the shared RISK_LINE", async () => {
  const { MERGED_RISK_LINE, MERGED_RISK_LINE_EN } = await import("../src/content/landing.ts");
  assert.equal(MERGED_RISK_LINE, "Signals can be wrong. Max 1% risk per trade. Education lang, not financial advice.");
  assert.equal(MERGED_RISK_LINE_EN, "Signals can be wrong. Max 1% risk per trade. Education only, not financial advice.");
  const g = stripC(read("src/components/landing/guest-landing.tsx"));
  assert.match(g, /\{lang === "en" \? MERGED_RISK_LINE_EN : MERGED_RISK_LINE\}/);
  const tr = stripC(read("src/components/landing/transfer-page.tsx"));
  assert.match(tr, /\{en \? RISK_LINE_EN_SHORT : RISK_LINE\}/);
});
await t("P2-1 fixes: /broker drops the extra short line; duplicates removed or trimmed with existing wording only", async () => {
  const b = read("src/app/broker/broker-guide.tsx");
  assert.ok(!/RISK_LINE/.test(b), "/broker: no shared short line (Design)");
  for (const c of [BROKER_COPY, BROKER_COPY_EN]) { assert.equal(count(c.riskBody, RISK_RE), 1); assert.equal(count(c.riskBody, EDU_RE), 1); }
  const trimmed = "Real risk of loss. Start small, laging may stop loss.";
  for (const f of ["src/app/start/page.tsx", "src/app/go/[code]/page.tsx"]) {
    assert.ok(main(f).includes("Education only, not financial advice. Real risk of loss. Start small, max 1% risk, laging may stop loss."), `${f} on main`);
    assert.ok(read(f).includes(trimmed), `${f}: only the non-duplicated part kept`);
  }
  assert.match(read("src/components/academy/accm-bridge.tsx"), /\{ACCM_BRIDGE_DISCLOSURE\}<\/p>\s*<p className="text-xs text-muted-foreground" data-testid="risk-line">\{RISK_LINE\}<\/p>\s*<\/section>/);
  assert.ok(read("src/components/academy/accm-bridge.tsx").includes(ACCM_BRIDGE_DISCLOSURE_SRC), "IB disclosure unchanged");
  assert.ok(!read("src/app/resources/page.tsx").includes("Education lang, not financial advice. Max 1% risk per trade."), "/resources: old duplicate removed");
  assert.ok(!/SHARED_RISK_LINE/.test(read("src/app/academy/gold-starter/page.tsx")));
});
await t("/community: RISK_LINE rendered next to the gold Join + IB line; meta description ACCM-first, not Discord-first, no 'libre'", async () => {
  const c = read("src/app/community/page.tsx");
  assert.match(c, /\{JOIN_SYSTEM_CTA\}[\s\S]*?\{IB_DISCLOSURE_TEXT\}<\/p>\s*<p className="text-xs text-muted-foreground" data-testid="risk-line">\{RISK_LINE\}<\/p>/);
  const desc = c.match(/const DESC =\s*"([^"]+)"/)?.[1];
  assert.ok(desc && /i-verify/.test(desc) && !/Discord|libre/i.test(desc), desc);
  assert.match(c, /description: DESC,[\s\S]*openGraph: \{[^}]*description: DESC/, "description and og:description share it");
  assert.ok(!/Discord|href="\/academy/.test(c.replace(/\/\/.*$/gm, "")), "no Discord, no Academy link on /community");
});
await t("/go/<code>: one gold (Start learning), outline Join the Trading System -> /system/join, no Discord-first next step; IB + RISK_LINE", async () => {
  const g = read("src/app/go/[code]/page.tsx");
  assert.equal(golds(g), 1);
  assert.match(g, /variant: "default" \}\)\} min-h-11`\}>\s*Start learning →/);
  // Follow-up (QA P3-8): the Join link is a NextStepLink again, so next_step_click (location "go") fires.
  assert.match(g, /<NextStepLink\s+location="go"\s+href="\/system\/join"\s+className=\{cn\(buttonVariants\(\{ variant: "outline" \}\)[^>]*>\s*\{JOIN_SYSTEM_CTA\}\s*<\/NextStepLink>/);
  assert.ok(!/partner community|GO_NEXT_STEP_HREF/.test(g), "Discord-first next step removed");
  assert.match(g, /\{IB_DISCLOSURE_TEXT\}<\/p>\s*<p className="text-xs text-muted-foreground" data-testid="risk-line">\{RISK_LINE\}<\/p>/);
});
await t("P3-4 (ACCM-first gate): /accm transfer FAQ points to the Transfer step; no timing promise kept verbatim", async () => {
  const j4 = (c) => c.faq.find((f) => /I-transfer|Transfer/.test(f.a)).a;
  assert.ok(j4(ACCM_COPY).endsWith("Hindi namin ma-promise kung gaano katagal — naka-depende ito sa ACCM."));
  assert.ok(j4(ACCM_COPY_EN).endsWith("We can't promise how long the transfer will take — timing depends on ACCM."));
});
await t("ACCM-first gate: self-check gone; 'Long-press to copy' kept with the visible Copy chip; sr-only ' (opens in a new tab)' leading space", async () => {
  assert.ok(!/minDeposit|\$50|Maya|tickFirst|SELF_CHECK/.test(read("src/app/accm/code-chip.tsx") + read("src/content/accm-guide.ts")));
  assert.equal(CODE_CHIP_UI.en.manual, "Long-press to copy");
  const chip = read("src/app/accm/code-chip.tsx");
  assert.match(chip, /aria-label=\{`Copy invitation code \$\{CODE\}`\}/);
  assert.match(chip, /Code: \{CODE\}/);
  assert.match(chip, /<svg /);
  assert.match(chip, /size-11/);
  assert.ok(!chip.includes("⧉"), "copy control is an SVG icon, not the ⧉ glyph");
  assert.ok(read("src/components/funnel/discord-apply-link.tsx").includes('lang === "en" ? " (opens in a new tab)" :'));
});
await t("P3-7: cron route comment covers both purges (1-day logs + ACCM 8-day bound)", async () => {
  const r = read("src/app/api/cron/members-cleanup/route.ts");
  assert.ok(r.includes("purge_member_gate_logs") && r.includes("purge_stale_accm_emails") && r.includes("up to 8 days") && r.includes("Monitoring the purge cron"));
  assert.ok(!r.includes("so the 1-day retention holds without the cron"));
});
// ---- disclosures + risk line byte-identical ----
await t("RISK_LINE, IB_DISCLOSURE_TEXT, EN disclosure, NEUTRAL_LICENSING_TEXT byte-identical to main / spec", async () => {
  const mt = main("src/config/training.ts"), mp = main("src/config/partners.ts");
  assert.ok(mt.includes(`export const RISK_LINE = ${JSON.stringify(RISK_LINE)};`));
  assert.equal(RISK_LINE, "Max 1% risk per trade. Education lang, not financial advice.");
  assert.ok(mp.includes(`export const IB_DISCLOSURE_TEXT = ${JSON.stringify(IB_DISCLOSURE_TEXT)};`));
  assert.equal(IB_DISCLOSURE_TEXT, "Partner broker ng GFX ang ACCM.");
  assert.ok(mp.includes(IB_DISCLOSURE_TEXT_EN), "EN line was already noted in partners.ts on main");
  assert.equal(IB_DISCLOSURE_TEXT_EN, "ACCM is GFX's partner broker.");
  assert.ok(read("src/content/legal/ib-disclosure.md").includes(IB_DISCLOSURE_TEXT_EN));
  assert.equal(RISK_LINE_EN_SHORT, "Max 1% risk per trade. Education only, not financial advice.");
  assert.ok(mp.includes(NEUTRAL_LICENSING_TEXT));
  assert.equal(SYSTEM_COPY.risk, RISK_LINE);
});
await t("IbDisclosureFull, accm-bridge disclosure, /broker risk box byte-identical to main", async () => {
  const full = (s) => jsxText(s.slice(s.indexOf("export function IbDisclosureFull"), s.lastIndexOf("}")));
  const ib = read("src/components/compliance/ib-disclosure.tsx");
  assert.ok(ib.includes(GATE_S5), "AC14: §5 = spec §3 text");
  assert.equal(full(withLegacyIbChoice(preGateS5(ib))), full(main("src/components/compliance/ib-disclosure.tsx")));
  const bridge = (s) => s.match(/export const ACCM_BRIDGE_DISCLOSURE =\s*`[^`]+`/)[0];
  assert.equal(bridge(read("src/components/academy/accm-bridge.tsx")), bridge(main("src/components/academy/accm-bridge.tsx")));
  const mb = main("src/app/broker/page.tsx");
  const box = mb.slice(mb.indexOf("Start small. Risk warning."), mb.indexOf("</div>", mb.indexOf("Start small. Risk warning.")));
  const body = jsxText(box.slice(box.indexOf('text-muted-foreground">') + 23, box.lastIndexOf("</p>")));
  assert.equal(BROKER_COPY.riskBody, body);
  assert.equal(BROKER_COPY.riskTitle, "Start small. Risk warning.");
  assert.match(read("src/app/broker/broker-guide.tsx"), /<IbDisclosureFull \/>/);
  // EN risk box: Appendix H verbatim.
  assert.equal(BROKER_COPY_EN.riskBody, "If you trade, start small with a cents account: only money you can afford to lose. Max 1% risk per trade, always with a stop loss. Trading forex, gold and CFDs with leverage carries a high risk of losing money and is not suitable for everyone. Education only, not financial advice. Only trade with money you can afford to lose.");
});
await t("IB line + risk line shown on every public page that names ACCM (PH + EN)", async () => {
  assert.equal(ACCM_COPY.ib, IB_DISCLOSURE_TEXT); assert.equal(ACCM_COPY_EN.ib, IB_DISCLOSURE_TEXT_EN);
  assert.equal(BROKER_COPY.ib, IB_DISCLOSURE_TEXT); assert.equal(BROKER_COPY_EN.ib, IB_DISCLOSURE_TEXT_EN);
  const g = read("src/components/landing/guest-landing.tsx");
  assert.match(g, /<AccmCtaPair[\s\S]*?<AccmLines en=\{lang === "en"\} \/>[\s\S]*?data-testid="no-deposit"/, "IB, licensing, no-deposit under the CTA pair");
  const tr = read("src/components/landing/transfer-page.tsx");
  assert.match(tr, /<TransferHelp lang=\{lang\} expanded goldMailto mailtoLabel=\{c\.openEmail\} copyLabel=\{c\.copyText\} \/>[\s\S]*?<AccmLines en=\{en\} \/>/);
  const v = read("src/app/system/join/join-view.tsx");
  assert.match(v, /\{en \? RISK_LINE_EN_SHORT : SYSTEM_COPY\.risk\}/);
  assert.match(v, /\{en \? IB_DISCLOSURE_TEXT_EN : IB_DISCLOSURE_TEXT\}/);
  assert.match(read("src/app/page.tsx"), /\{RISK_LINE\}/);
  const bridge = read("src/components/academy/accm-bridge.tsx");
  assert.ok(bridge.indexOf("Open ACCM account") > 0 && bridge.indexOf("Open ACCM account") < bridge.indexOf("{ACCM_BRIDGE_DISCLOSURE}"));
  assert.ok(!bridge.includes("(optional)") && !/free lahat/.test(bridge), "spec §3: accm-bridge drops '(optional)' + free copy");
});

// ---- /accm risk: long text inside the existing "Risk warning" expander (render) ----
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "gfx-simp-"));
const require = createRequire(path.join(root, "package.json"));
for (const [mod, src] of Object.entries({ "config/training": "src/config/training.ts", "components/academy/risk-footer": "src/components/academy/risk-footer.tsx" })) {
  let code = ts.transpileModule(read(src), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  code = code.replace(/require\("@\/([^"]+)"\)/g, (_, m) => `require(${JSON.stringify(path.join(tmp, m + ".js"))})`);
  code = code.replace(/require\("([^."/@][^"]*|@[^/"]+\/[^"]+)"\)/g, (_, m) => `require(${JSON.stringify(require.resolve(m))})`);
  fs.mkdirSync(path.dirname(path.join(tmp, mod + ".js")), { recursive: true });
  fs.writeFileSync(path.join(tmp, mod + ".js"), code);
}
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const RF = require(path.join(tmp, "components/academy/risk-footer.js"));
const strip = (h) => h.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, "");
const split = (h) => { const i = h.indexOf("<details"); return { outside: strip(h.slice(0, i)), inside: strip(h.slice(i, h.indexOf("</details>"))) }; };
await t("RiskFooter wording byte-identical to main (Start small + long text); RISK_EDU_LINE = lesson-risk-dedupe single NFA line", async () => {
  const m = jsxText(main("src/components/academy/risk-footer.tsx"));
  assert.ok(m.includes(`<strong>Start small.</strong> ${RF.RISK_START_SMALL} </p>`));
  // lesson-risk-dedupe spec: the bilingual line counted as two NFA hits; now one Taglish line, "walang profit promises" kept.
  assert.ok(m.includes("Education only, not financial advice. Education lang, hindi financial advice, at walang profit promises."), "old line was on main");
  assert.equal(RF.RISK_EDU_LINE, "Education lang, not financial advice, at walang profit promises.");
  assert.ok(m.includes(`> ${RF.RISK_WARNING_LONG} </p>`));
  assert.ok(RF.RISK_WARNING_LONG.startsWith("GFX Society provides trading education only"));
});
await t("RiskFooter default (Academy pages): rendered text unchanged from main", async () => {
  const h = strip(renderToStaticMarkup(React.createElement(RF.RiskFooter)));
  assert.equal(h, `Start small. ${RF.RISK_START_SMALL}${RF.RISK_EDU_LINE}Risk warning${RF.RISK_WARNING_LONG}`);
});
await t("/accm: short RISK_LINE visible; Start small + Education + long warning only inside the closed Risk warning <details>", async () => {
  const html = renderToStaticMarkup(React.createElement(RF.RiskFooter, { compact: "tl" }));
  const { outside, inside } = split(html);
  assert.equal(outside, RISK_LINE);
  assert.equal(inside, `Risk warning${"Start small. " + RF.RISK_START_SMALL}${RF.RISK_EDU_LINE}${RF.RISK_WARNING_LONG}`);
  assert.ok(!/<details[^>]*\sopen/.test(html), "expander closed by default");
  assert.equal(html.match(/<details/g).length, 1, "the one existing expander");
  assert.match(html, /<summary[^>]*>Risk warning<\/summary>/);
});
await t("/en/accm: RISK_LINE_EN_SHORT visible; English long warning (byte-identical) inside the expander; no Taglish", async () => {
  const html = renderToStaticMarkup(React.createElement(RF.RiskFooter, { compact: "en" }));
  const { outside, inside } = split(html);
  assert.equal(outside, RISK_LINE_EN_SHORT);
  assert.equal(inside, `Risk warning${RF.RISK_WARNING_LONG}`);
  assert.ok(!/\b(lang|ang|sa|mo|laging|kaya)\b/.test(strip(html)));
});

// ---- Signals card ----
await t("Signals card: UU invite via DiscordApplyLink, secondary not gold, no badge, hidden if invite is null, order", async () => {
  const tr = read("src/app/training/page.tsx");
  assert.match(tr, /\{DISCORD_INVITE_URL \? \(/);
  assert.match(tr, /<DiscordApplyLink page="training" testId="card-signals" className=\{cn\(card, "min-h-11 items-center hover:bg-muted\/40"\)\}>/);
  const a = tr.indexOf('testId="card-signals"');
  const card = tr.slice(tr.lastIndexOf("<DiscordApplyLink", a), tr.indexOf("</DiscordApplyLink>", a) + "</DiscordApplyLink>".length);
  assert.ok(!/aria-disabled|signalsBadge|Coming soon|variant: "default"|bg-primary|border-primary/.test(card), card);
  assert.ok(!("signalsBadge" in ME.home), "no Coming soon badge");
  const s = [ME.home.signalsTitle, ME.home.signalsLine].join(" ");
  assert.equal(ME.home.signalsTitle, "Signals"); assert.equal(ME.home.signalsLine, "Live signals sa Universe Unlimited");
  assert.ok(!/\d/.test(s), "no dates or numbers");
  assert.ok(!/profit|win|pips?|accura|%|guarant|daily|weekly|vip|free/i.test(s), "no performance claims or VIP");
  const order = ["card-continue", "card-courses", "card-signals", "card-account"].map((id) => tr.indexOf(`"${id}"`));
  assert.ok(order.every((i, k) => i > 0 && (k === 0 || i > order[k - 1])), "Continue, Courses, Signals, Account");
  assert.match(tr, /<Link href="\/courses"/); assert.match(tr, /<Link href="\/account"/);
  assert.ok(!/IB_DISCLOSURE|Partner broker/.test(tr), "members area: no IB line");
  assert.equal(tr.match(/<MembersFooter/g)?.length, 1, "risk line once");
  const { DISCORD_INVITE_URL } = await import("../src/config/journey.ts");
  assert.equal(DISCORD_INVITE_URL, "https://discord.gg/5HnHAhWjU");
  assert.ok(!/AZb5Gk9xNP/.test(read("src/config/journey.ts")));
});

// ---- EN pages ----
await t("EN J4 caption, EN reuse verbatim, JOIN_COPY_EN keys match JOIN_COPY", async () => {
  assert.equal(TRANSFER_COPY_EN.caption, "Template from the GFX team. Copy or open it as is.");
  assert.equal(TRANSFER_COPY.caption, "Template mula sa GFX team. I-copy o i-open as is.");
  assert.deepEqual(Object.keys(JOIN_COPY_EN).sort(), Object.keys(JOIN_COPY).sort());
  assert.deepEqual(Object.keys(REQUEST_COPY_EN).sort(), Object.keys(REQUEST_COPY).sort());
  assert.deepEqual(Object.keys(TRANSFER_COPY_EN).sort(), Object.keys(TRANSFER_COPY).sort());
  for (const k of ["loginCta", "signupLink"]) assert.equal(JOIN_COPY_EN[k], JOIN_COPY[k], k);
  // Sprint 3 (explorer-linked-tiers-spec §3): join gold is "I-link ang ACCM account mo" / "Link your ACCM account".
  assert.equal(JOIN_COPY.submit, "I-link ang ACCM account mo"); assert.equal(JOIN_COPY_EN.submit, "Link your ACCM account");
  assert.ok(!("continueGoldReset" in JOIN_COPY) && !("academyLink" in JOIN_COPY), "ACCM-first gate: no Gold Reset / free Academy links on the join door");
  assert.equal(JOIN_COPY_EN.title, "Verify your account"); assert.equal(JOIN_COPY.title, "I-verify ang account mo");
  assert.equal(JOIN_COPY.notVerified, "Iche-check pa namin. Pag na-move ka na under GFX, bubukas ito pag nag-log in ka ulit.");
  assert.equal(JOIN_COPY.registerLink, "Wala pang account? Mag-register →");
  assert.equal(JOIN_COPY_EN.loggedOutIntro, "Log in with your Academy account to verify your membership.");
  assert.equal(JOIN_COPY.loggedOutIntro, "Log in with your Academy account para ma-verify ang membership mo.");
  assert.equal(JOIN_COPY_EN.helpSummary, "Having trouble?"); assert.equal(JOIN_COPY.helpSummary, "May problema?");
  assert.equal(SYSTEM_UNDER_CTA_EN, "This is members-only for people registered with ACCM under GFX's IB line.");
  const form = read("src/app/system/join/join-form.tsx"), help = read("src/app/system/join/transfer-help.tsx");
  assert.match(form, /lang === "en"\s*\? \{ C: JOIN_COPY_EN, R: REQUEST_COPY_EN/);
  assert.match(help, /const T = lang === "en" \? TRANSFER_COPY_EN : TRANSFER_COPY;/);
});
await t("EN headlines + no ACCM in titles except the approved landing H1", async () => {
  const { LANDING_TITLE, LANDING_COPY, LANDING_COPY_EN, TRANSFER_PAGE_COPY, TRANSFER_PAGE_COPY_EN } = await import("../src/content/landing.ts");
  assert.ok(!/ACCM/.test(LANDING_TITLE));
  assert.match(LANDING_COPY.h1, /ACCM/, "approved ACCM-in-H1 exception");
  assert.match(LANDING_COPY_EN.h1, /ACCM/, "approved ACCM-in-H1 exception");
  for (const h of [TRANSFER_PAGE_COPY.h1, TRANSFER_PAGE_COPY_EN.h1, TRANSFER_PAGE_COPY.title, TRANSFER_PAGE_COPY_EN.title, LOCKED_COPY.tl.h1, LOCKED_COPY.en.h1]) {
    assert.ok(!/ACCM/.test(h), h);
  }
  assert.equal(BROKER_COPY.h1, "Start small when you're ready"); assert.equal(BROKER_COPY_EN.h1, "Start small when you're ready");
  for (const c of [BROKER_COPY, BROKER_COPY_EN]) for (const k of ["h1", "title"]) assert.ok(!/ACCM/.test(c[k]), `${c.path} ${k}`);
  assert.ok(!/ACCM/.test(JOIN_COPY.title + JOIN_COPY_EN.title));
  assert.match(read("src/app/broker/broker-guide.tsx"), /openGraph: \{\s*title: c\.title/);
});
await t("language switch + hreflang both ways on landing / transfer / broker / join", async () => {
  const pairs = [
    ["src/components/landing/guest-landing.tsx", "/en", "/"],
    ["src/components/landing/transfer-page.tsx", "/en/accm/transfer", "/accm/transfer"],
    ["src/app/broker/broker-guide.tsx", "/en/broker", "/broker"],
    ["src/app/system/join/join-view.tsx", "/en/system/join", "/system/join"],
  ];
  for (const [f, en, tl] of pairs) assert.ok(read(f).includes(`enHref="${en}" tlHref="${tl}"`), f);
  for (const f of ["src/app/page.tsx", "src/app/en/page.tsx", "src/app/accm/transfer/page.tsx", "src/app/en/accm/transfer/page.tsx", "src/app/broker/broker-guide.tsx", "src/app/system/join/page.tsx", "src/app/en/system/join/page.tsx"]) {
    const s = read(f);
    assert.match(s, /languages: \{ en: "\/en(?:\/[a-z/]+)?", "fil-PH": "\/[a-z/]*", "x-default": "\/[a-z/]*" \}/, f);
  }
  assert.match(read("src/components/academy/language-switch.tsx"), /enHref = EN, tlHref = TL/, "Gold Starter defaults kept");
});
await t("EN join door: login/signup return to /en/system/join; same actions; next loop guard", async () => {
  assert.equal(joinLoginPath("", "/en/system/join"), "/login?next=%2Fen%2Fsystem%2Fjoin");
  assert.equal(joinSignupPath("", "/en/system/join"), "/signup?next=%2Fen%2Fsystem%2Fjoin");
  assert.equal(joinPath("/courses/a/b", "/en/system/join"), "/en/system/join?next=%2Fcourses%2Fa%2Fb");
  assert.equal(joinBaseFrom("/en/system/join"), "/en/system/join");
  for (const bad of [null, "", "https://evil.test", "/en/system/joinx", "/login"]) assert.equal(joinBaseFrom(bad), "/system/join", String(bad));
  assert.equal(memberNext("/en/system/join"), MEMBERS_HOME);
  assert.equal(memberNext("/en/system/join?next=/x"), MEMBERS_HOME);
  const form = read("src/app/system/join/join-form.tsx");
  assert.equal(form.match(/<input type="hidden" name="join_base" value=\{base\} \/>/g)?.length, 2);
  assert.match(form, /import \{ joinConsent, submitAccessRequest, type JoinState, type RequestState \} from "\.\/actions";/);
  assert.ok(!fs.existsSync(path.join(root, "src/app/en/system/join/actions.ts")), "no second action file");
});

// ---- copy rules ----
await t("copy rules on all new / changed public copy: no VIP, PDE, income/profit/win-rate claims, free bot, demo first, internal names", async () => {
  const copy = JSON.stringify([ACCM_COPY, ACCM_COPY_EN, BROKER_COPY, BROKER_COPY_EN, JOIN_COPY, JOIN_COPY_EN, SYSTEM_UNDER_CTA_EN, CODE_CHIP_UI, HOME_HERO, LOCKED_COPY, ME.home, TRANSFER_COPY_EN])
    + ["src/app/page.tsx", "src/app/community/page.tsx", "src/app/start/page.tsx", "src/components/academy/accm-bridge.tsx", "src/app/training/page.tsx", "src/content/landing.ts", "src/lib/landing/gold-quiz.ts"].map(read).join("");
  const stripped = copy.replace(/\/\/.*$|\/\*[\s\S]*?\*\/|\{\/\*[\s\S]*?\*\/\}/gm, "").replace(/Live gold trading kasama si Ben — mag-register sa ACCM under GFX\./g, "").replace(/Trade gold live with Ben — register with ACCM under GFX\./g, "");
  for (const re of [/\bVIP\b/i, /\bPDE\b/, /win[- ]?rate/i, /\bincome\b/i, /free bot/i, /demo first/i, /\bJarvis\b/, /\bBenjamin\b/, /Ben [A-Z][a-z]+/]) assert.ok(!re.test(stripped), String(re));
  // "profit" / "guarantee" only as negations (risk disclaimers), never as a claim.
  for (const m of copy.matchAll(/[^.]*\b(profit|guarantee)[^.]*\./gi)) assert.match(m[0], /\b(no|not|walang|hindi|is profit guaranteed|guaranteed ba)\b|\?/i, m[0]);
  assert.ok(!/Discord community namin ay para sa/.test(read("src/app/community/page.tsx")), "no Discord-first block");
  assert.ok(!/NextStepLink/.test(read("src/app/page.tsx") + read("src/app/community/page.tsx") + read("src/app/start/page.tsx")), "Discord-first next step removed");
  assert.ok(!/makakasali ka rin sa GFX Society Discord/.test(read("src/components/academy/accm-bridge.tsx")), "Discord-promise paragraph deleted");
  assert.ok(!/Messenger/.test(copy.replace(/Wala kaming Messenger|We don't use Messenger/g, "")));
});
await t("EN copy objects carry no Taglish", async () => {
  const vals = (o) => (typeof o === "string" ? [o] : typeof o === "function" ? [o("x", "y")] : Object.values(o ?? {}).flatMap(vals));
  const { LANDING_COPY_EN: L_EN, TRANSFER_PAGE_COPY_EN: T_EN } = await import("../src/content/landing.ts");
  const en = JSON.stringify(vals([ACCM_COPY_EN, BROKER_COPY_EN, JOIN_COPY_EN, SYSTEM_UNDER_CTA_EN, CODE_CHIP_UI.en, LOCKED_COPY.en, REQUEST_COPY_EN, TRANSFER_COPY_EN, L_EN, T_EN]));
  for (const w of ["ang", "lang", "mo", "namin", "kung", "hindi", "pera", "laging", "muna", "ito", "sa", "mag-", "i-"]) assert.ok(!new RegExp(`(^|[\\s"(])${w}(?=[\\s".,)])`, "i").test(en), w);
});

// ---- docs G6 / G7 ----
await t("docs G6: purge bound says within / up to 8 days (Privacy v1.5), not 'after 7 days'; G7: cron monitoring note", async () => {
  const d = read("docs/accm-confirm-mailer.md");
  assert.ok(!/after 7 days/.test(d));
  assert.match(d, /purged within \(up to\) 8 days/);
  assert.match(d, /"within 8 days"[\s\S]*"up to 8\s+days"/);
  const p = read("src/content/legal/privacy-notice-v1.5.md");
  assert.ok(p.includes("within 8 days if it isn't") && p.includes("up to 8 days if you don't confirm it"), "Privacy v1.5 wording");
  assert.match(d, /### Monitoring the purge cron \(`purge_member_gate_logs`\)/);
  assert.match(d, /\[cron\/members-cleanup\] purge failed/);
  assert.ok(read("src/app/api/cron/members-cleanup/route.ts").includes('"[cron/members-cleanup] purge failed"'), "log line named in the doc exists");
});

// ======== Follow-up PR (simplicity-followup): P2.6, P3, /broker link, P3-8, gold-starter, P3-6 ========
await t("P2.6 /system: compact; one gold = Join the Trading System; rows in one closed expander; members-only line, RISK_LINE x1, IB line", async () => {
  const s = read("src/app/system/page.tsx");
  assert.equal(golds(s), 1);
  assert.match(s, /<Link href="\/system\/join" className=\{cn\(buttonVariants\(\{ variant: "default" \}\)[^>]*>\s*\{JOIN_SYSTEM_CTA\}/);
  assert.match(s, /<Expander summary=\{SYSTEM_ROWS_SUMMARY\} testId="system-rows">[\s\S]*C\.rows\.map[\s\S]*<\/Expander>/);
  assert.ok(!/<Expander[^>]*open/.test(s), "rows closed by default");
  assert.match(s, /\{C\.underCta\}/); assert.equal(s.match(/\{C\.risk\}/g)?.length, 1); assert.match(s, /\{IB_DISCLOSURE_TEXT\}/);
  assert.equal(SYSTEM_COPY.risk, RISK_LINE);
  assert.ok(!("joinCta" in SYSTEM_COPY), "old 'Join as member' CTA retired (Design: swap to JOIN_SYSTEM_CTA)");
  const m = main("src/content/members-gate.ts");
  for (const k of ["title", "intro", "underCta"]) assert.ok(m.includes(JSON.stringify(SYSTEM_COPY[k]).slice(1, -1)), `SYSTEM_COPY.${k} unchanged`);
  for (const row of SYSTEM_COPY.rows) assert.ok(m.includes(row.body), "row copy unchanged");
  assert.equal(SYSTEM_ROWS_SUMMARY, "Ano ang kasama?");
});
await t("P2.6 /courses: compact cards (title, chip, price, action); notes under a closed Learn more; 24px padding; gold logic unchanged", async () => {
  const c = read("src/app/courses/page.tsx");
  assert.ok(!/catalog\.forWho|catalog\.included/.test(c), "who-it's-for + included list only on /courses/<slug>");
  assert.match(read("src/app/courses/[slug]/page.tsx"), /catalog\.forWho[\s\S]*catalog\.included\.map/);
  assert.match(c, /<Expander summary="Learn more" testId="courses-learn-more">\s*<p>\{INCLUDED_NOTE\}<\/p>\s*<p>\{COMING_LATER_COURSE_NOTE\}<\/p>\s*<\/Expander>\s*<MembersFooter \/>/);
  assert.match(c, /max-w-\[640px\] flex-1 flex-col gap-6 px-6/);
  assert.match(c, /text-muted-foreground">\{COURSES_LEDE\.ph\}<\/p>/);
  assert.equal(COURSES_LEDE.ph, "Self-paced, Taglish.");
  assert.equal(COURSES_LEDE.en, "Self-paced. Lessons in Taglish for now.");
  // PH line on PH pages only: nothing under src/app/en (or EN copy files) uses the PH lede or COURSES_LEDE.ph.
  const enFiles = execFileSync("git", ["ls-files", "src/app/en", "src/content"], { cwd: root, encoding: "utf8" }).split("\n").filter((f) => /\.(tsx?|mjs)$/.test(f));
  for (const f of enFiles) {
    const src = read(f);
    if (f.startsWith("src/app/en/") || /_EN\b|\ben\b/.test(f)) assert.ok(!src.includes("Self-paced, Taglish.") && !src.includes("COURSES_LEDE.ph"), `${f}: no PH lede on /en`);
  }
  assert.ok(!read("src/app/courses/page.tsx").includes("COURSES_LEDE.en"), "PH /courses uses the PH lede");
  assert.equal(c.match(/COMING_LATER_COURSE_NOTE\}/g)?.length, 1, "coming-later line once");
  // ACCM-first gate: pickGold is back to main's "not a member -> verify" (Explorer clause removed with EXPLORER_COURSES = []).
  const gate = c.match(/function pickGold[\s\S]*?\n\}/)[0].replace(/  \/\/ Not Linked[^\n]*\n/, "");
  assert.equal(main("src/app/courses/page.tsx").match(/function pickGold[\s\S]*?\n\}/)[0].replace(/  \/\/ Not signed in[^\n]*\n/, ""), gate, "pickGold = main");
});
await t("P2.6 /account: Delete copy + form in a closed <details>, wording unchanged; risk line once (MembersFooter for members, own line otherwise)", async () => {
  const a = read("src/app/account/page.tsx");
  assert.match(a, /<Expander summary="Delete my account" heading testId="delete-account"[^>]*>[\s\S]*<DeleteAccountForm \/>\s*<\/Expander>/);
  const words = (x) => x.replace(/<[^>]+>|\{" "\}/g, " ").replace(/\s+/g, " ");
  for (const frag of ["Ide-delete nito agad ang account mo at ang Academy data mo: profile, lesson progress, quiz attempts, diagnostic results at activity events. Hindi na ito maibabalik.",
    "Itatago lang namin ang consent record mo (anong boxes ang na-tick mo at kailan) nang 3 years, naka-link lang sa one-way hash ng email mo, bilang proof of consent, as described in the"]) {
    assert.ok(words(main("src/app/account/page.tsx")).includes(frag) && words(a).includes(frag), frag.slice(0, 40));
  }
  assert.equal(a.match(/data-testid="risk-line">\{RISK_LINE\}/g)?.length, 2, "logged-out view + non-member view");
  assert.match(a, /\{showMembersNav\(membership\) \? null : \(\s*<p className="text-xs text-muted-foreground" data-testid="risk-line">\{RISK_LINE\}<\/p>/, "own line only when MembersFooter is not shown");
});
await t("P3 type/spacing pass (Appendix G): H1 24px inner / 30px landing, H2 18px, 24px page padding, 16px card padding, 12px radius", async () => {
  const gs = read("src/app/academy/gold-starter/page.tsx");
  assert.match(gs, /flex-col gap-8 px-6 py-6/); assert.ok(!/text-xl font-semibold/.test(gs), "gold-starter H2 18px");
  assert.match(read("src/app/go/[code]/page.tsx"), /<h1 className="text-2xl font-bold tracking-tight">Welcome to GFX Society<\/h1>/);
  assert.match(read("src/app/start/page.tsx"), /bg-amber-500\/10 p-4 text-sm/);
  assert.match(read("src/components/landing/discord-prep.tsx"), /<Expander summary=\{summary\} testId="discord-prep" id=\{ACCM_DISCORD_ID\}>/, "Discord #verify prep under a closed expander on the landing");
  assert.match(read("src/app/courses/page.tsx"), /<h2 className="text-lg font-semibold">/);
  const ib = read("src/components/compliance/ib-disclosure.tsx");
  assert.ok(ib.includes(GATE_S5));
  assert.equal(withLegacyIbChoice(preGateS5(ib)), read_at("a141f8f4d09dbf677cc86c3d13924c566649e744", "src/components/compliance/ib-disclosure.tsx"), "IB disclosure file unchanged except the UU sentence + gate §5");
  // Required 18+ signup consent wording stays byte-identical; join-v2 consent was added as its own required tick (funnel simplify v3).
  const signup = read("src/app/signup/page.tsx");
  const baseSignup = read_at("a141f8f4d09dbf677cc86c3d13924c566649e744", "src/app/signup/page.tsx");
  const req = (s) => s.slice(s.indexOf("I am 18 or older"), s.indexOf("Required ito para ma-create"));
  assert.equal(req(signup), req(baseSignup), "required 18+ consent text untouched");
  assert.match(signup, /id="joinConsent"/);
  assert.match(signup, /JOIN_COPY\.consentCheckbox/);
});
function read_at(ref, f) { return execFileSync("git", ["show", `${ref}:${f}`], { cwd: root, encoding: "utf8" }); }
await t("/broker link: muted text link on /resources, /accm and /en/accm (Design P2 note); never gold, not in the bottom nav", async () => {
  const res = read("src/app/resources/page.tsx");
  assert.match(res, /<Link href="\/broker" className="inline-flex min-h-11 items-center self-start text-sm text-muted-foreground underline" data-testid="broker-link">\s*Choosing a broker →\s*<\/Link>/);
  // ACCM-first gate spec v2 §2 B: /accm is the fork wireframe only (no /broker link there any more).
  assert.ok(!/broker/i.test(read("src/components/layout/bottom-nav.tsx")), "bottom nav unchanged (5 items at 360px)");
  assert.equal(golds(res), 0);
});
await t("P3-8: next_step_click restored on /go Join (NextStepLink, fixed location label); event props carry no PII", async () => {
  const n = read("src/components/funnel/next-step-link.tsx");
  assert.match(n, /onClick=\{\(\) => gfxEvent\("next_step_click", \{ location \}\)\}/);
  assert.match(n, /href = NEXT_STEP_HREF,/);
  const { safeProps } = await import("../src/lib/analytics/events.ts");
  assert.deepEqual(safeProps({ location: "go", utm_source: "instagram", utm_content: "fb261012_lotsize", a: "me@example.test", b: "09171234567" }),
    { location: "go", utm_source: "instagram", utm_content: "fb261012_lotsize" });
  assert.match(read("src/lib/analytics/events.ts"), /track\(name, safeProps\(\{ \.\.\.firstTouch\(\), \.\.\.props \}\)\)/);
  assert.ok(!/GO_NEXT_STEP_HREF|NEXT_STEP_HREF/.test(read("src/lib/links/go-codes.ts")), "unused GO_NEXT_STEP_HREF removed");
});
await t("/academy/gold-starter: next-step copy (Design PR71) is Join-first (outline Join -> /system/join, then the ACCM steps link); one gold (Lesson 1)", async () => {
  const gs = read("src/app/academy/gold-starter/page.tsx");
  const sec = gs.match(/data-testid="gold-starter-next">([\s\S]*?)<\/section>/)[1];
  assert.match(sec, /<p data-testid="gold-starter-next-copy">\s*Kapag ready ka na, puwede kang mag-join sa Trading System\. Sa ngayon, focus muna sa Starter Kit at Lesson 1\.\s*<\/p>/);
  assert.ok(!/Para sa later/.test(sec), "old 'Para sa later' copy gone");
  const iJoin = sec.indexOf("href={OPEN_SYSTEM_HREF}"), iSteps = sec.indexOf("Tingnan ang steps →");
  assert.ok(iJoin > 0 && iSteps > iJoin, "Join before the steps link");
  assert.match(sec, /variant: "outline"/); assert.ok(!/variant: "default"/.test(sec), "not gold");
  assert.ok(!/partner community|Discord/i.test(sec), "not Discord-first");
  assert.match(sec, /\{IB_DISCLOSURE_TEXT\}/);
  const implicitGold = gs.match(/buttonVariants\(\{ size: "lg" \}\)/g)?.length ?? 0; // default variant = gold
  assert.equal(golds(gs) + implicitGold, 1);
});
await t("P3-6: members-only hint before the Join click on /community and gold-starter (home + /start no longer have a Join)", async () => {
  assert.equal(MEMBERS_ONLY_HINT, "Members-only ang Trading System.");
  assert.ok(!read("src/app/page.tsx").includes("MEMBERS_ONLY_HINT") && !read("src/app/start/page.tsx").includes("MEMBERS_ONLY_HINT"));
  const c = read("src/app/community/page.tsx");
  assert.ok(c.indexOf("{MEMBERS_ONLY_HINT}") > 0 && c.indexOf("{MEMBERS_ONLY_HINT}") < c.indexOf("{JOIN_SYSTEM_CTA}"), "/community: before the gold Join");
  assert.ok(read("src/app/academy/gold-starter/page.tsx").includes("{MEMBERS_ONLY_HINT}"));
});
await t("QA P3-5 stays closed: /community risk line asserted here and in simplicity-e2e", async () => {
  assert.ok(RISK_PAGES.some((p) => p.route === "/community" && p.shared));
  assert.match(read("scripts/qa/simplicity-e2e.mjs"), /slug: "community", path: "\/community", gold: JOIN, risk: RISK_LINE/);
});

// ======== /en/academy/gold-starter Variant B (cents-first), en-gold-starter-risk-fix.md §1 ========
// .tsx copy module: transpile with the same helper approach as RiskFooter above (JSX values -> React elements).
const loadEnGs = () => {
  const code = ts.transpileModule(read("src/content/en-gold-starter.tsx"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText
    .replace(/require\("([^."/@][^"]*|@[^/"]+\/[^"]+)"\)/g, (_, m) => `require(${JSON.stringify(require.resolve(m))})`);
  const f = path.join(tmp, "content/en-gold-starter.js");
  fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, code);
  return require(f);
};
await t("/en/academy/gold-starter Variant B: exact strings; Disclaimer byte-intact; extra NFA paragraph removed; one mode only", async () => {
  const G = loadEnGs();
  assert.equal(G.RISK_LINE_EN, "If you trade, start small with a cents account: only money you can afford to lose. Max 1% risk per trade, always with a stop loss.");
  assert.equal(G.BOX.items[1], "Start small with a cents account: real money, but only small amounts you can afford to lose, always with a stop loss.");
  const DISC = "Trading involves a real risk of loss. GoldFX Global is an education project of GFX Society. Education only, not financial advice. If you trade, start small (e.g. a cents account), max 1% risk per trade, always with a stop loss.";
  assert.equal(G.DISCLAIMER, DISC);
  assert.ok(main("src/content/en-gold-starter.tsx").includes(`const DISCLAIMER_NO_DEMO =\n  "${DISC}";`), "same bytes as the pre-sprint live Disclaimer");
  const faq = G.FAQ.find((f) => f.q === "Where should I trade?");
  assert.equal(faq.a, "Lesson 3 explains how cents accounts work, if you want to try small real money you can afford to lose. An MT5 demo is optional, only to learn the buttons. You'll learn how to check a broker's licence yourself.");
  assert.ok(!("ib" in faq), "IB flag dropped (Design amendment 15 Nov)");
  assert.ok(!("RISK_MODE" in G), "demo_first switch removed");
  const pg = read("src/app/en/academy/gold-starter/page.tsx");
  assert.ok(!pg.includes("<p className=\"mt-1\">Education only, not financial advice.</p>"), "golden-rule NFA paragraph removed");
  assert.match(pg, /<strong>\{RISK_LINE_EN\}<\/strong>/);
  assert.match(pg, /<strong>Disclaimer:<\/strong> \{DISCLAIMER\}/);
});
await t("/en/academy/gold-starter: no ACCM mention, so no IB line (en-gold-starter-risk-fix.md amendment 15 Nov)", async () => {
  const pg = read("src/app/en/academy/gold-starter/page.tsx"), c = read("src/content/en-gold-starter.tsx");
  assert.ok(!/IB_DISCLOSURE|faq-ib-line/.test(pg), "IB line removed from the FAQ");
  assert.ok(!/ACCM/.test(stripC(pg) + stripC(c)), "ACCM not named on the page; if it ever is, one IB line goes right under that mention");
});
await t("No demo-first wording in EN site copy (/en pages, EN content, *_EN copy objects)", async () => {
  const DEMO_FIRST = /demo first|demo-first|start on a demo|practi[cs]e on a demo|on your demo|demo account first|demo muna/i;
  const files = execFileSync("git", ["ls-files", "src/app/en", "src/content", "src/config"], { cwd: root, encoding: "utf8" }).split("\n").filter((f) => /\.(tsx?|md)$/.test(f));
  for (const f of files) {
    const src = stripC(read(f)).replace(/^\s*\/\/.*$/gm, "");
    assert.ok(!DEMO_FIRST.test(src), `${f}: ${src.match(new RegExp(`.{0,40}(${DEMO_FIRST.source}).{0,40}`, "i"))?.[0]}`);
  }
  const G = loadEnGs();
  const all = JSON.stringify([G.RISK_LINE_EN, G.BOX.items.filter((x) => typeof x === "string"), G.FAQ, G.DISCLAIMER]);
  assert.ok(!DEMO_FIRST.test(all));
});
// ======== lesson-end-buttons (en-gold-starter-risk-fix.md §2) + QA P3-10 / P3-12 ========
await t("LessonNav: one mid-course label 'Next lesson →' (no 'Start {level} →'); last Academy lesson = gold Join -> /system/join", async () => {
  const n = read("src/components/academy/lesson-nav.tsx");
  assert.ok(!/Start \{nextLevelTitle\}|Next module|partner community|guided training|sumali sa\s+Discord/.test(stripC(n)), "old labels / Discord-first copy gone");
  assert.equal(n.match(/<span className="text-base font-semibold">Next lesson →<\/span>/g)?.length, 2, "level-end + mid-level both 'Next lesson →'");
  assert.match(n, /<NextStepLink\s+location="academy_complete"\s+href=\{OPEN_SYSTEM_HREF\}\s+className=\{cn\(buttonVariants\(\{ variant: "default" \}\)[^>]*>\s*\{OPEN_SYSTEM_CTA\}\s*<\/NextStepLink>/);
  assert.match(n, /\{MEMBERS_ONLY_HINT\}<\/p>\s*\{\/\*[^]*?\*\/\}\s*<NextStepLink\s+location="academy_complete"/, "hint before the Join");
  assert.ok(n.includes("{IB_DISCLOSURE_TEXT}"));
  // Each branch renders exactly one gold: level-end box (next) | Academy-complete box | mid-level link.
  assert.equal(n.match(/variant: "default"/g)?.length, 2, "NEXT_GOLD + Join");
});
await t("LessonHelp (P3-13): muted 'Paano sumali sa Universe Unlimited Discord →' -> /accm#discord under closed 'May problema?', with the IB line; /accm invite keeps its UU label", async () => {
  const n = read("src/components/academy/lesson-nav.tsx");
  const h = n.slice(n.indexOf("export function LessonHelp"), n.indexOf("export function LessonNav"));
  assert.match(h, /<Expander summary=\{JOIN_COPY\.helpSummary\} testId="lesson-help">/);
  assert.match(h, /<NextStepLink location="lesson_help" href=\{LESSON_DISCORD_HREF\} className="inline-flex min-h-11 items-center self-start underline">\s*\{LESSON_DISCORD_LINK\}/);
  const AG = await import("../src/content/accm-guide.ts");
  assert.equal(AG.LESSON_DISCORD_LINK, "Paano sumali sa Universe Unlimited Discord →");
  assert.equal(AG.LESSON_DISCORD_HREF, "/#discord");
  assert.equal(AG.ACCM_DISCORD_ID, "discord");
  assert.ok(!/discord\.gg|DISCORD_INVITE_URL|DiscordApplyLink/.test(h), "ACCM first: never straight to Discord from a lesson");
  assert.ok(!/variant/.test(h), "not a button");
  assert.match(h, /\{IB_DISCLOSURE_TEXT\}/);
  assert.equal(JOIN_COPY.helpSummary, "May problema?");
  const lp = read("src/app/academy/[levelSlug]/[lessonSlug]/page.tsx");
  assert.equal(lp.match(/<LessonHelp \/>/g)?.length, 1, "one help expander on every lesson");
  assert.ok(!/DiscordAfterAccmReminder|afterPrimary=/.test(lp), "Discord reminder cards removed from lessons");
  assert.ok(!fs.existsSync(path.join(root, "src/components/funnel/discord-after-accm-reminder.tsx")), "unused reminder component deleted");
});
await t("Training lesson ends: 'Next lesson →' (no 'Next module →'); Gold Reset last = gold Join + muted Back; GSB/GAS last -> capstone; capstone has the one gold Join", async () => {
  const c = read("src/app/courses/[slug]/[lessonSlug]/page.tsx");
  assert.ok(!/Next module →|Go to capstone/.test(c));
  assert.match(c, /className=\{nextGold\} data-testid="lesson-next">\s*<span className="text-base font-semibold">Next lesson →<\/span>\s*<span className="text-sm opacity-80">\{next\.title\}<\/span>/);
  assert.match(c, /<Link href=\{`\/courses\/\$\{slug\}\/capstone`\} className=\{nextGold\} data-testid="lesson-next">\s*<span className="text-base font-semibold">Next lesson →<\/span>\s*<span className="text-sm opacity-80">Capstone<\/span>/);
  assert.match(c, /<Link href=\{membership === "none" \? "\/system\/join" : OPEN_SYSTEM_HREF\} className=\{gold\} data-testid="lesson-join">\s*\{membership === "none" \? JOIN_SYSTEM_CTA : OPEN_SYSTEM_CTA\}/);
  assert.match(c, /className="inline-flex min-h-11 items-center self-start text-sm text-muted-foreground underline">\s*Back to Gold Reset/);
  assert.match(c, /Next module \(pass the quiz first\)/, "locked state unchanged (outline, disabled)");
  const cap = read("src/app/courses/[slug]/capstone/page.tsx");
  assert.equal(golds(cap), 1);
  assert.match(cap, /<Link href=\{membership === "none" \? "\/system\/join" : OPEN_SYSTEM_HREF\} className=\{cn\(buttonVariants\(\{ variant: "default" \}\), "min-h-11 w-full"\)\} data-testid="capstone-join">\s*\{membership === "none" \? JOIN_SYSTEM_CTA : OPEN_SYSTEM_CTA\}/);
  assert.match(cap, /<ContentDisclaimerFooter disclaimer=\{cap\?\.disclaimer\} \/>/, "risk/NFA via the content disclaimer (or MembersFooter), unchanged");
  assert.ok(!/IB_DISCLOSURE/.test(c + cap), "no IB line in the members area");
});
await t("QA P3-10: gold-starter Join and 'Tingnan ang steps' log distinct next_step_click locations", async () => {
  const gs = read("src/app/academy/gold-starter/page.tsx");
  assert.match(gs, /<NextStepLink\s+location="gold_starter_join"\s+href=\{OPEN_SYSTEM_HREF\}/);
  assert.match(gs, /<NextStepLink location="gold_starter_steps" className="inline-flex min-h-11 items-center self-start font-medium underline">\s*Tingnan ang steps →/);
  assert.ok(!/location="gold_starter"/.test(gs));
  const nsl = read("src/components/funnel/next-step-link.tsx");
  for (const l of ["gold_starter_join", "gold_starter_steps", "lesson_help", "academy_complete"]) assert.ok(nsl.includes(`| "${l}"`), l);
  const { safeProps } = await import("../src/lib/analytics/events.ts");
  assert.deepEqual(safeProps({ location: "gold_starter_join", x: "a@b.test" }), { location: "gold_starter_join" }, "PII filter kept");
});
await t("QA P3-12: collapsed /account delete section keeps an h2 'Delete my account' inside <summary>", async () => {
  assert.match(read("src/components/layout/expander.tsx"), /\{heading \? <h2 className="text-sm font-medium">\{summary\}<\/h2> : summary\}/);
  assert.match(read("src/app/account/page.tsx"), /<Expander summary="Delete my account" heading testId="delete-account"/);
});

// ======== lesson-risk-dedupe (footer + P3-13 anchor + DB scripts) ========
await t("Academy lessons in code: RiskFooter renders exactly one 'Max 1% risk per trade' and one NFA visibly; lesson tree adds none", async () => {
  const h = renderToStaticMarkup(React.createElement(RF.RiskFooter));
  const { outside } = split(h);
  const QA_RISK = /Max 1% risk per trade/g, QA_NFA = /(?:not|hindi) financial advice/gi;
  assert.equal(outside.match(QA_RISK)?.length, 1); assert.equal(outside.match(QA_NFA)?.length, 1);
  // Code that renders on a lesson page besides the DB body: lesson page, nav, help, end card, progress, prompts.
  const lp = read("src/app/academy/[levelSlug]/[lessonSlug]/page.tsx");
  assert.equal(lp.match(/<RiskFooter \/>/g)?.length, 2, "Lesson 1 slot + other lessons slot");
  assert.match(lp, /\{isLesson1 && \(\s*<>\s*<RiskFooter \/>/); assert.match(lp, /\{!isLesson1 && <RiskFooter \/>\}/);
  for (const f of ["src/app/academy/[levelSlug]/[lessonSlug]/page.tsx", "src/components/academy/lesson-nav.tsx", "src/components/funnel/lesson1-end-card.tsx", "src/components/academy/lesson-progress-bar.tsx", "src/components/academy/save-progress-prompt.tsx", "src/components/academy/mark-complete-button.tsx", "src/app/academy/[levelSlug]/page.tsx"]) {
    const src = stripC(read(f));
    assert.ok(!QA_RISK.test(src) && !/(?:not|hindi) financial advice/i.test(src), `${f}: no extra risk/NFA sentence`);
  }
  assert.match(read("src/app/academy/[levelSlug]/page.tsx"), /<RiskFooter \/>/, "level index keeps the footer (never zero)");
  assert.equal(RISK_LINE, "Max 1% risk per trade. Education lang, not financial advice.", "RISK_LINE byte-identical");
});
await t("/accm compact footer: visible line still RISK_LINE / RISK_LINE_EN_SHORT; new RISK_EDU_LINE only inside the closed expander", async () => {
  const { outside, inside } = split(renderToStaticMarkup(React.createElement(RF.RiskFooter, { compact: "tl" })));
  assert.equal(outside, RISK_LINE); assert.ok(inside.includes(RF.RISK_EDU_LINE));
});
await t("P3-13: id=\"discord\" on the landing Discord prep expander, opened by OpenOnHash", async () => {
  const g = read("src/components/landing/discord-prep.tsx");
  assert.match(g, /<Expander summary=\{summary\} testId="discord-prep" id=\{ACCM_DISCORD_ID\}>[\s\S]*?\{copy\.discordPrep\}[\s\S]*?<\/Expander>\s*<OpenOnHash id=\{ACCM_DISCORD_ID\} \/>/);
  assert.match(read("src/components/layout/expander.tsx"), /<details id=\{id\}/);
  const o = read("src/components/layout/open-on-hash.tsx");
  assert.match(o, /window\.location\.hash !== `#\$\{id\}`/); assert.match(o, /el\.open = true/); assert.match(o, /"hashchange"/);
  assert.match(read("src/components/funnel/gate-lines.tsx"), />\s*Universe Unlimited Discord →\s*<\/DiscordApplyLink>/, "pre-verify invite label (muted)");
});
await t("UU partner cutover: ACCM + FAQ copy, invite fallback, no old invite in app fallbacks or tests", async () => {
  assert.equal(ACCM_COPY.discordPrep, "Ihanda ang ACCM User ID mo. Sa server, pumunta sa #verify. Huwag ibigay ang password, OTP, o ID documents mo.");
  assert.equal(ACCM_COPY_EN.discordPrep, "Have your ACCM User ID ready. In the server, go to #verify. Never share your password, OTP, or ID documents.");
  // ACCM-first gate: the /accm Discord card/expander became one muted link (spec §0); IB disclosure bumped for §5 (AC14).
  assert.match(read("src/content/legal/ib-disclosure.md"), /^Last updated: 29 Nov 2026$/m);
  for (const f of ["src/content/legal/privacy-notice-v1.6.md", "src/content/legal/privacy-notice.md"]) {
    const p = read(f);
    assert.ok(p.includes("The Universe Unlimited Discord is a partner community for members who registered with ACCM through our link. To join, use the invite on this site and complete verification in the server (#verify). There is no site join form."), f);
    assert.ok(!/Discord community namin|admins of our Discord community|Discord server namin|### Discord community join application/.test(p), f);
  }
  const { DISCORD_INVITE_URL } = await import("../src/config/journey.ts");
  assert.equal(DISCORD_INVITE_URL, "https://discord.gg/5HnHAhWjU");
  for (const f of [
    "src/config/journey.ts",
    "src/content/accm-guide.ts",
    "scripts/test-simplicity.mjs",
    "scripts/qa/simplicity-e2e.mjs",
    "scripts/qa/lesson-end-e2e.mjs",
    "scripts/test-access-request.mjs",
    "scripts/test-accm-confirm-mail.mjs",
  ]) assert.ok(!/https:\/\/discord\.gg\/AZb5Gk9xNP/.test(read(f)), f);
});
await t("DB scripts (supabase/scripts/20261115_lesson_risk_dedupe): by id, no new table/grant, RAISE guards, pinned md5s, self-contained revert restoring updated_at", async () => {
  const dir = "supabase/scripts/20261115_lesson_risk_dedupe";
  const F = (f) => read(`${dir}/${f}`);
  for (const f of ["README.md", "01_backup.sql", "02_apply.sql", "03_revert.sql", "verify.sql", "local-test.mjs"]) assert.ok(fs.existsSync(path.join(root, dir, f)), f);
  const noC = (s) => s.replace(/--.*$/gm, "");
  const apply = F("02_apply.sql"), backup = F("01_backup.sql"), revert = F("03_revert.sql"), verify = F("verify.sql");
  const SLUGS = ["what-is-the-financial-market", "stocks-vs-forex-vs-gold", "how-do-traders-make-money", "bull-market-vs-bear-market", "what-is-a-spread", "what-is-a-broker", "candlestick-anatomy", "candlestick-patterns", "pips-lots-and-leverage", "types-of-orders", "cents-account-your-first-real-money-practice", "real-money-and-your-emotions", "opening-your-accm-account"];
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, MD5 = /^[0-9a-f]{32}$/;
  // P2-SQL-2: no table, schema, RLS or grant anywhere; only public.lessons is written.
  for (const [n, f] of [["backup", backup], ["apply", apply], ["revert", revert], ["verify", verify]]) {
    assert.ok(!/\b(create|alter|drop|truncate)\s+(table|schema|policy|role|function)\b/i.test(noC(f)) && !/\b(grant|revoke)\b/i.test(noC(f)) && !/row level security/i.test(noC(f)), `${n}: no DDL / grants`);
    assert.ok(!/lessons_backup_20261115_risk_dedupe/.test(f), `${n}: no backup table`);
  }
  for (const [n, f] of [["backup", backup], ["verify", verify]]) assert.ok(!/\b(insert|update|delete|merge|do)\b\s/i.test(noC(f).replace(/\bupdated_at\b/g, "")), `${n}: read-only SELECT`);
  assert.equal(noC(apply).match(/\bupdate public\.lessons\b/g)?.length, 1); assert.equal(noC(revert).match(/\bupdate public\.lessons\b/g)?.length, 1);
  // P2-SQL-1: a 13-row manifest keyed by id, with level_id + slug and pinned before/after md5s.
  const man = JSON.parse(apply.match(/\$m\$([\s\S]*?)\$m\$/)[1]);
  assert.equal(man.length, 13); assert.deepEqual(man.map((m) => m.slug).sort(), [...SLUGS].sort());
  for (const m of man) { assert.match(m.id, UUID); assert.match(m.level_id, UUID); for (const k of ["before_content_md5", "before_tk_md5", "after_content_md5", "after_tk_md5"]) assert.match(m[k], MD5); }
  assert.equal(new Set(man.map((m) => m.id)).size, 13);
  const rman = JSON.parse(revert.match(/\$m\$([\s\S]*?)\$m\$/)[1]);
  assert.deepEqual(rman.map(({ id, level_id, slug, after_content_md5, after_tk_md5, before_content_md5, before_tk_md5 }) => [id, level_id, slug, after_content_md5, after_tk_md5, before_content_md5, before_tk_md5]),
    man.map(({ id, level_id, slug, after_content_md5, after_tk_md5, before_content_md5, before_tk_md5 }) => [id, level_id, slug, after_content_md5, after_tk_md5, before_content_md5, before_tk_md5]), "revert pins the same rows/md5s");
  for (const m of man) for (const [n, f] of [["backup", backup], ["verify", verify]]) assert.ok(f.includes(`'${m.id}'::uuid, '${m.level_id}'::uuid, '${m.slug}'`), `${n}: ${m.slug} by id`);
  // Every write matches by primary key id (+ level_id/slug sanity + md5 state), never by slug alone.
  assert.match(noC(apply), /where l\.id = e\.id\s+and l\.level_id = e\.level_id and l\.slug = e\.slug\s+and md5\(l\.content\) = e\.before_content_md5 and md5\(l\.key_takeaways::text\) = e\.before_tk_md5;/);
  assert.match(noC(revert), /where l\.id = e\.id and o\.id = e\.id\s+and l\.level_id = e\.level_id and l\.slug = e\.slug\s+and md5\(l\.content\) = e\.after_content_md5 and md5\(l\.key_takeaways::text\) = e\.after_tk_md5;/);
  for (const f of [apply, revert, verify, backup]) assert.ok(!/where l\.slug in/.test(noC(f)), "no slug-only match");
  // RAISE guards: one transaction / DO block; exact 13; rerun no-op; mixed/drifted abort; post-check.
  for (const [n, f, tag] of [["apply", apply, "lrd_apply"], ["revert", revert, "lrd_revert"]]) {
    assert.match(noC(f), new RegExp(`^\\s*begin;\\s*do \\$${tag}\\$[\\s\\S]*\\$${tag}\\$;\\s*commit;\\s*$`), `${n}: begin; DO; commit`);
    assert.match(f, /if n_ok <> 13 then\s+raise exception/); assert.match(f, /get diagnostics n_upd = row_count;\s+if n_upd <> 13 then raise exception/);
    assert.match(f, /for update;/);
  }
  assert.match(apply, /if n_after = 13 then\s+raise notice '[^']*already in the AFTER state\. Nothing changed\.';\s+return;/);
  assert.match(apply, /if n_before <> 13 then\s+raise exception '[^']*mixed or drifted/);
  assert.match(apply, /if n_after <> 13 then raise exception '[^']*rolled back/);
  assert.match(revert, /if n_before = 13 then\s+raise notice '[^']*already hold the original text\. Nothing changed\.';\s+return;/);
  assert.match(revert, /if n_after <> 13 then\s+raise exception '[^']*exact AFTER state/);
  assert.match(revert, /if n_before <> 13 then raise exception '[^']*original md5/);
  // Revert is self-contained: 13 dollar-quoted originals (unique tag), restores updated_at too.
  const T = "$lrd_orig_20261115$";
  const lits = [...revert.matchAll(/\('([0-9a-f-]{36})'::uuid,\n {7}\$lrd_orig_20261115\$[\s\S]*?\$lrd_orig_20261115\$,\n {7}\$lrd_orig_20261115\$[\s\S]*?\$lrd_orig_20261115\$::jsonb,\n {7}'(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d(?:\.\d+)?\+00)'::timestamptz\)/g)];
  assert.equal(lits.length, 13); assert.deepEqual(lits.map((x) => x[1]).sort(), man.map((m) => m.id).sort());
  assert.equal(noC(revert).split(T).length - 1, 13 * 4, "tag used only for the 26 literals");
  assert.match(noC(revert), /set content = o\.content, key_takeaways = o\.key_takeaways, updated_at = o\.updated_at/);
  // Apply transform + wording (D per Design: "Risk no more than 1% of your account ...").
  const CLOSING = "Trading involves real risk of loss. GFX provides education only, not financial advice. Kung magte-trade ka, start small sa cents account: pera lang na kaya mong mawala. Max 1% risk per trade, laging may stop loss.";
  const SHORT = "Kung magte-trade ka, start small sa cents account: pera lang na kaya mong mawala. Max 1% risk per trade, laging may stop loss.";
  const D_NEW = "Risk no more than 1% of your account on each trade, with a stop-loss on every trade.";
  for (const s of [CLOSING, SHORT, D_NEW, "Disclosure: ACCM is GFX's partner broker.", "Max 1% risk per trade, stop-loss on every trade."]) assert.ok(apply.includes(`$s$${s}$s$`), s);
  assert.ok(!apply.includes("Use no more than 1% of the account"), "old D wording gone");
  assert.ok(!/Max 1% risk per trade/.test(D_NEW) && !/demo first|VIP|PDE/i.test(D_NEW));
  assert.match(apply, /replace\(l\.content, E'\\n' \|\| short \|\| E'\\n\\n## ', E'\\n\\n## '\)/);
  assert.match(apply, /e\.edit in \('C', 'BC'\) and l\.key_takeaways ->> -1 = short then l\.key_takeaways - \(-1\)/);
  assert.deepEqual(Object.fromEntries(man.map((m) => [m.slug, m.edit])), { "what-is-the-financial-market": "A", "stocks-vs-forex-vs-gold": "A", "how-do-traders-make-money": "A", "bull-market-vs-bear-market": "A", "what-is-a-spread": "A", "what-is-a-broker": "B", "candlestick-anatomy": "B", "candlestick-patterns": "B", "pips-lots-and-leverage": "B", "types-of-orders": "B", "cents-account-your-first-real-money-practice": "BC", "real-money-and-your-emotions": "C", "opening-your-accm-account": "D" });
  assert.match(F("README.md"), /01_backup\.sql[\s\S]*02_apply\.sql[\s\S]*verify\.sql[\s\S]*03_revert\.sql/);
});
await t("OpenOnHash (P3-16): focuses the native <summary> only when the fragment is #id (load + hashchange); no trap", async () => {
  const o = stripC(read("src/components/layout/open-on-hash.tsx"));
  assert.match(o, /if \(window\.location\.hash !== `#\$\{id\}`\) return;[\s\S]*el\.open = true;\s*el\.scrollIntoView\(\{ block: "start" \}\);\s*el\.querySelector\("summary"\)\?\.focus\(\{ preventScroll: true \}\);/);
  assert.equal(o.match(/\.focus\(/g)?.length, 1, "the only focus call sits after the hash guard");
  assert.ok(!/keydown|tabindex|tabIndex|inert|aria-modal/.test(o), "no focus trap");
  assert.match(o, /addEventListener\("hashchange", sync\)/); assert.match(o, /removeEventListener\("hashchange", sync\)/);
});

await t("ACCM-first gate /courses + /courses/<slug>: lock line (same as /locked) for every course incl. Gold Reset, no 'Free' chip; Link copy only for signed-in Explorers", async () => {
  const c = read("src/app/courses/page.tsx"), d = read("src/app/courses/[slug]/page.tsx");
  assert.equal(ME.verifyCta, "Verify membership →");
  assert.match(c, /return explorer \? \(\s*<>\s*<p className="text-sm text-muted-foreground">\{LOCKED_COPY\.tl\.h1\}<\/p>\s*<Link href="\/system\/join" className=\{style\(false\)\}>\{ME\.home\.linkCta\}<\/Link>\s*<\/>\s*\) : \(\s*<>\s*<p className="text-sm text-muted-foreground">\{LOCKED_COPY\.tl\.h1\}<\/p>\s*<Link href="\/system\/join" className=\{style\(gold\)\}>\{ME\.verifyCta\}<\/Link>/);
  assert.ok(!/"Free"|isExplorerCourse|GOLD_RESET_PATH/.test(c), "no Free badge / Explorer Gold Reset branch");
  assert.match(c, /explorer=\{t\.tier === "explorer"\}/);
  assert.match(d, /if \(membership === "none" && v\.state !== "owned"\) redirect\(lockedRewritePath\(`\/courses\/\$\{slug\}`\)\);/, "page-level backup");
  assert.ok(!/isExplorerCourse/.test(d));
});

await t("ACCM-first gate guards (AC6, AC9-13): page backups, /locked noindex, sitemap/robots/OG, banned words, muted UU link, one edu line", async () => {
  const { readdirSync, statSync } = await import("node:fs");
  const walk = (d) => readdirSync(path.join(root, d)).flatMap((f) => { const p = `${d}/${f}`; return statSync(path.join(root, p)).isDirectory() ? walk(p) : [p]; });
  // AC6: page-level backup (loading.tsx streams before the proxy's work is visible in some paths).
  for (const f of ["academy/page.tsx", "academy/[levelSlug]/page.tsx", "academy/[levelSlug]/[lessonSlug]/page.tsx", "academy/gold-starter/page.tsx", "en/academy/gold-starter/page.tsx", "start/page.tsx", "diagnostic/page.tsx", "diagnostic/[sessionId]/page.tsx", "diagnostic/[sessionId]/results/page.tsx", "learning/page.tsx", "dashboard/page.tsx", "dashboard/competency/[key]/page.tsx"])
    assert.match(read(`src/app/${f}`), /await requireLinked\(/, f);
  assert.match(read("src/app/locked/page.tsx"), /robots: \{ index: false, follow: false \}/);
  assert.ok(!/from\(|lessons|levels|access_requests|allowlist/.test(stripC(read("src/app/locked/page.tsx"))), "no lesson titles or request status on /locked");
  // AC10
  const sm = stripC(read("src/app/sitemap.ts"));
  assert.ok(!/academy|\/start|\/courses|\/training|\/diagnostic|\/learning|\/dashboard|from\("lessons"\)/.test(sm), "sitemap: no locked route, no lesson URL");
  const rb = read("src/app/robots.ts");
  for (const r of ["/academy", "/en/academy", "/start", "/courses", "/training", "/diagnostic"]) assert.ok(rb.includes(`"${r}"`), `robots disallows ${r}`);
  assert.ok(!/free/i.test(read("src/app/opengraph-image.tsx")), "OG image has no Free");
  // AC11 (legal "Requests are free" in the privacy notice excepted; code comments and test ids ignored)
  const shipped = [...walk("src/app"), ...walk("src/content"), ...walk("src/components"), "src/lib/site.ts", "src/config/academy.ts", "src/config/journey.ts", "src/config/members-home.ts", "src/config/training.ts"]
    .filter((f) => /\.(tsx?|md)$/.test(f) && !/privacy-notice-v1\.5\.md$/.test(f));
  const bad = /\bLibre\b|\blibre\b|\bFree\b|free course|no signup|no sign-up|\bVIP\b|\bPDE\b|demo first|Demo muna/;
  for (const f of shipped) {
    const txt = stripC(read(f)).replace(/Requests are free[^.]*\./g, "");
    for (const line of txt.split("\n")) assert.ok(!bad.test(line), `${f}: ${line.trim().slice(0, 120)}`);
  }
  // AC9: no User ID input anywhere on the site
  for (const f of shipped.filter((f) => f.endsWith(".tsx"))) assert.ok(!/<input[^>]*(user[_ -]?id|userId)/i.test(read(f)), f);
  // AC12: the only outbound UU invite pre-verify is the muted gate-lines link
  const users = shipped.filter((f) => f.endsWith(".tsx") && read(f).includes("<DiscordApplyLink"));
  assert.deepEqual(users.sort(), ["src/app/training/page.tsx", "src/components/funnel/gate-lines.tsx"], "/training = Linked Signals card (unchanged)");
  assert.match(read("src/components/funnel/gate-lines.tsx"), /<DiscordApplyLink page=\{page\}[^>]*className=\{MUTED_LINK\}/);
  // AC13 / v3: one risk line render per gate page (linked home keeps RISK_LINE; guest + lock use the merged line).
  assert.equal(read("src/app/page.tsx").match(/\{RISK_LINE\}/g)?.length, 1, "linked home footer");
  assert.match(read("src/components/landing/guest-landing.tsx"), /data-testid="risk-line">\s*\{lang === "en" \? MERGED_RISK_LINE_EN : MERGED_RISK_LINE\}/);
  assert.match(read("src/app/locked/page.tsx"), /data-testid="risk-line">\{en \? MERGED_RISK_LINE_EN : MERGED_RISK_LINE\}/);
});

await t("PR85 Design answers: /accm out of the sitemap (noindex); /tt + /go/<code> land on / with the same UTMs + first-touch capture; Linked label", async () => {
  const sm = stripC(read("src/app/sitemap.ts"));
  assert.match(sm, /"\/accm\/transfer"/);
  assert.match(sm, /"\/en\/accm\/transfer"/);
  assert.match(sm, /"\/en"/);
  assert.ok(!/"\/accm"/.test(sm) && !/"\/en\/accm"/.test(sm), "bare /accm and /en/accm stay out of the sitemap");
  const { resolveGoCode } = await import("../src/lib/links/go-codes.ts");
  for (const [code, src, med] of [["ig_bio", "instagram", "bio"], ["fb261012_lotsize", "facebook", "organic_post"], ["ref_m0042", "referral", "member"], ["tt_bio", "tiktok", "bio"]]) {
    const g = resolveGoCode(code);
    assert.equal(g.href, `/?utm_source=${src}&utm_medium=${med}&utm_campaign=gold_pilot_2026q4&utm_content=${code}`, code);
  }
  assert.equal(resolveGoCode("nope"), null);
  assert.match(read("next.config.ts"), /source: "\/tt",[\s\S]*?"\/\?utm_source=tiktok&utm_medium=bio&utm_campaign=gold_pilot_2026q4&utm_content=tt_bio"/);
  assert.match(read("src/app/page.tsx"), /<FirstTouch \/>/, "home captures first-touch UTMs (was gold-starter)");
  assert.equal(OPEN_SYSTEM_CTA, "Buksan ang Trading System →"); assert.equal(OPEN_SYSTEM_CTA_EN, "Open the Trading System →"); assert.equal(OPEN_SYSTEM_HREF, "/training");
});

await t("QA PR85 P2-1: the global bottom nav hides Academy + Progress unless Linked (AC1); confirm title has no ACCM (AC2)", async () => {
  const nav = stripC(read("src/components/layout/bottom-nav.tsx"));
  for (const href of ["/academy", "/dashboard"]) assert.match(nav, new RegExp(`href: "${href}"[^}]*linkedOnly: true`), `${href} is linkedOnly`);
  for (const href of ["/", "/resources", "/community"]) assert.match(nav, new RegExp(`href: "${href}"[^}]*linkedOnly: false`), `${href} shown to everyone`);
  assert.match(nav, /linked = false/, "default is the non-Linked nav");
  assert.match(nav, /\.filter\(\(item\) => linked \|\| !item\.linkedOnly\)/);
  const layout = stripC(read("src/app/layout.tsx"));
  assert.match(layout, /const linked = await isLinkedForNav\(\);/, "layout: membership decided on the server");
  assert.match(layout, /<BottomNav linked=\{linked\} \/>/);
  assert.ok(!/<BottomNav \/>/.test(layout), "no ungated BottomNav in the layout");
  const gate = stripC(read("src/components/layout/bottom-nav-gate.tsx"));
  assert.match(gate, /getMembership\(\)\)\.membership !== "none"/);
  assert.match(gate, /catch \{\s*return false;/);
  const m = /title: "([^"]+)"/.exec(read("src/app/system/join/confirm/page.tsx"));
  assert.ok(m && !/ACCM/i.test(m[1]), `confirm <title> has no ACCM: ${m?.[1]}`);
});

console.log(`ALL PASS simplicity (${n})`);
