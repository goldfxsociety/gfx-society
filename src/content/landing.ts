/**
 * ACCM funnel simplify (v3) copy. PH = balanced Taglish; EN = plain English, meaning identical.
 * Risk/IB/licensing strings that already live in config are imported, not retyped, except the
 * landing's merged risk line (spec §0), which prepends "Signals can be wrong." to the existing
 * RISK_LINE / RISK_LINE_EN_SHORT text.
 */
import { RISK_LINE, RISK_LINE_EN_SHORT } from "@/config/training";

export const MERGED_RISK_LINE = `Signals can be wrong. ${RISK_LINE}` as const;
export const MERGED_RISK_LINE_EN = `Signals can be wrong. ${RISK_LINE_EN_SHORT}` as const;

/** Browser-title / OG: must not name ACCM (spec §1). */
export const LANDING_TITLE = "GFX Trading System — live gold trading, step by step";

export const LANDING_COPY = {
  lang: "fil" as const,
  path: "/",
  enPath: "/en",
  transferPath: "/accm/transfer",
  eyebrow: "GFX Society",
  h1: "Live gold trading kasama si Ben — mag-register sa ACCM under GFX.",
  lead: "Live TRXProScalper sa XAUUSD M1, para sa members ng GFX line.",
  register: "Wala pa akong ACCM, mag-register",
  transfer: "May ACCM na ako, lipat sa GFX",
  noDeposit: "Walang minimum deposit para ma-verify sa GFX.",
  invitation: "Invitation code:",
  included: "Kasama lahat basta under GFX ka.",
  login: "Member ka na? Log in →",
  unavailable: "Hindi available ang link ngayon. Subukan ulit mamaya.",
  heroAlt: "TRXProScalper indicator on a XAUUSD M1 chart (third-party tool)",
  heroCaptionTool: "Third-party tool",
  heroCaptionRest: " · UU Discord",
  membersGet: [
    { title: "Trading System", body: "Structured courses, step by step." },
    { title: "Gold Reset", body: "Buong course: para sa members ng GFX line." },
    { title: "AI Gold signals sa Universe Unlimited Discord", body: "Signals sa #ai-signals, para sa members ng GFX line." },
    { title: "Community ng GFX line", body: "Kasama ang members ng GFX line." },
  ],
  goldResetTitle: "Gold Reset preview",
  goldResetBody: "Silip lang. Buong course: para sa members ng GFX line.",
  quizTitle: "1-minute Gold quiz",
  quizIntro: "4 na tanong. Knowledge lang — walang score na naka-save.",
  discordSummary: "Paano sumali sa Universe Unlimited Discord",
};

export const LANDING_COPY_EN = {
  lang: "en" as const,
  path: "/en",
  enPath: "/en",
  transferPath: "/en/accm/transfer",
  eyebrow: "GFX Society",
  h1: "Trade gold live with Ben — register with ACCM under GFX.",
  lead: "Live TRXProScalper on XAUUSD M1, for members of the GFX line.",
  register: "I don't have ACCM yet — register",
  transfer: "I have ACCM — move to GFX",
  noDeposit: "No minimum deposit to get verified with GFX.",
  invitation: "Invitation code:",
  included: "Everything's included once you're under GFX.",
  login: "Already a member? Log in →",
  unavailable: "The link isn't available right now. Please try again later.",
  heroAlt: LANDING_COPY.heroAlt,
  heroCaptionTool: LANDING_COPY.heroCaptionTool,
  heroCaptionRest: LANDING_COPY.heroCaptionRest,
  membersGet: [
    { title: "Trading System", body: "Structured courses, step by step." },
    { title: "Gold Reset", body: "The full course is for members of the GFX line." },
    { title: "AI Gold signals in the Universe Unlimited Discord", body: "Signals in #ai-signals, for members of the GFX line." },
    { title: "Community of the GFX line", body: "With the members of the GFX line." },
  ],
  goldResetTitle: "Gold Reset preview",
  goldResetBody: "A look only. The full course is for members of the GFX line.",
  quizTitle: "1-minute Gold quiz",
  quizIntro: "4 questions. Knowledge only — no score is saved.",
  discordSummary: "How to join the Universe Unlimited Discord",
};

export const TRANSFER_PAGE_COPY = {
  back: "← Bumalik",
  h1: "Lipat sa GFX in 1 email",
  lead: "I-tap. Bubukas ang email app mo, naka-fill na lahat. Gamitin ang email na naka-register sa ACCM.",
  openEmail: "Buksan ang email",
  copyText: "Copy text",
  copyFallback: "Hindi nagbukas ang email app? I-copy at i-send manually.",
  unlock: "Nai-move ka na? I-unlock dito →",
  title: "Lipat sa GFX in 1 email",
};

export const TRANSFER_PAGE_COPY_EN = {
  back: "← Back",
  h1: "Move to GFX in one email",
  lead: "Tap. Your email app opens, already filled in. Use the email registered with ACCM.",
  openEmail: "Open email",
  copyText: "Copy text",
  copyFallback: "Email app didn't open? Copy and send it yourself.",
  unlock: "Already moved? Unlock here →",
  title: "Move to GFX in one email",
};

export type LandingCopy = typeof LANDING_COPY;
export type TransferPageCopy = typeof TRANSFER_PAGE_COPY;
