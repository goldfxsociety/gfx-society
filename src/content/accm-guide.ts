/**
 * /accm and /en/accm copy. ACCM-first gate (accm-first-gate-spec.md v2 §2 B–D, §3, §4.2): one page with
 * ?step=register|transfer. PH strings are Taglish; EN strings are plain English, meaning identical. Same keys so one
 * layout renders either. ACCM never in an H1 or <title> here (only the home hero H1 may name ACCM).
 */
import { IB_DISCLOSURE_TEXT, IB_DISCLOSURE_TEXT_EN, NEUTRAL_LICENSING_TEXT } from "@/config/partners";

export type FaqItem = { q: string; a: string; /** Append the short IB disclosure (small) after the answer. */ ib?: boolean };

type S = string;
export type AccmCopy = {
  lang: "fil" | "en"; path: S; joinHref: S; title: S; description: S; ib: S;
  fork: { h1: S; label: S; register: S; have: S };
  register: { back: S; h1: S; s1: S; s2: S; s3: S; cta: S; noDeposit: S; done: S; transfer: S; unavailable: S; risk: S };
  transfer: { h1: S; sent: S };
  how: S; discordLabel: S; discordPrep: S; faq: FaqItem[];
};

export const ACCM_COPY: AccmCopy = {
  lang: "fil",
  path: "/accm",
  joinHref: "/system/join?next=%2Facademy",
  title: "Isang step bago ang Academy",
  description: "Mag-register o i-transfer ang account mo sa GFX, tapos i-verify. Start small, max 1% risk. Education only.",
  ib: IB_DISCLOSURE_TEXT,
  fork: {
    h1: "Isang step bago ang Academy",
    label: "May ACCM account ka na ba?",
    register: "Wala pa — mag-register",
    have: "Meron na",
  },
  register: {
    back: "← Bumalik",
    h1: "Mag-open ng cents account",
    s1: "I-tap ang button. Bubukas ang ACCM site.",
    s2: "Invitation code:",
    s3: "I-verify ang email mo sa ACCM, tapos KYC sa ACCM site.",
    cta: "Open cents account →",
    noDeposit: "Walang minimum deposit para ma-verify sa GFX.",
    done: "Tapos na — i-verify na",
    transfer: "Naka-register ka na sa ibang IB? I-transfer →",
    unavailable: "Hindi available ang link ngayon. Subukan ulit mamaya.",
    risk: "Pera lang na kaya mong mawala. Max 1% risk per trade.",
  },
  transfer: { h1: "I-transfer ang account mo sa GFX", sent: "Nai-email ko na — i-verify na →" },
  how: "Paano ito gumagana?",
  discordLabel: "Universe Unlimited Discord",
  discordPrep:
    "Ihanda ang ACCM User ID mo. Sa server, pumunta sa #verify. Huwag ibigay ang password, OTP, o ID documents mo.",
  faq: [
    { q: "Kailangan ko ba ng ACCM account para sa Academy?", a: "Oo. Para sa members ang Academy: mag-register o mag-transfer sa GFX, tapos i-verify." },
    {
      q: "Paano ako mave-verify?",
      a: "Pagka-register, i-tap ang \"Tapos na — i-verify na\". Log in with your Academy account at i-link ang ACCM account mo. Email lang ang kailangan. Kung hindi pa namin makita, i-submit ang request para ma-review.",
      ib: true,
    },
    {
      q: "Naka-register ka na sa ACCM pero sa ibang IB?",
      a: "I-tap ang \"I-transfer\" at i-email ang ACCM gamit ang template. Huwag mag-open ng second account. Hindi namin ma-promise kung gaano katagal — naka-depende ito sa ACCM.",
      ib: true,
    },
    {
      q: "Hindi available ang ACCM sa bansa mo?",
      a: "Hindi ka namin mabibigyan ng access ngayon. Huwag gumamit ng VPN o maling address.",
    },
    {
      q: "Magkano ang minimum deposit?",
      a: "Walang minimum deposit para ma-verify sa GFX. Kung magte-trade ka, start with a cents account, small money na kaya mong mawala, max 1% risk, laging may stop loss.",
    },
    { q: "Licensed ba ang ACCM?", a: NEUTRAL_LICENSING_TEXT },
    {
      q: "Ano ang cents account?",
      a: "Real-money account na naka-cents ang balance, kaya maliit ang taya habang natututo ka. Real pa rin ang losses.",
    },
    { q: "Kailangan ko ba ng demo?", a: "Hindi required. Optional ang demo sa loob ng MT5 app kung gusto mo lang matutunan ang buttons." },
    { q: "Guaranteed ba kikita?", a: "Hindi. Maraming traders ang natatalo. Start small, max 1% risk, laging may stop loss." },
  ],
};

export const ACCM_COPY_EN: AccmCopy = {
  lang: "en",
  path: "/en/accm",
  joinHref: "/en/system/join?next=%2Facademy",
  title: "One step before the Academy",
  description: "Register or transfer your account to GFX, then verify. Start small, max 1% risk. Education only.",
  ib: IB_DISCLOSURE_TEXT_EN,
  fork: {
    h1: "One step before the Academy",
    label: "Do you have an ACCM account?",
    register: "No — register",
    have: "Yes, I have one",
  },
  register: {
    back: "← Back",
    h1: "Open a cents account",
    s1: "Tap the button. The ACCM site opens.",
    s2: "Invitation code:",
    s3: "Verify your email with ACCM, then do KYC on the ACCM site.",
    cta: "Open cents account →",
    noDeposit: "No minimum deposit to get verified with GFX.",
    done: "Done — verify me",
    transfer: "Already with another IB? Transfer →",
    unavailable: "The link isn't available right now. Please try again later.",
    risk: "Only money you can afford to lose. Max 1% risk per trade.",
  },
  transfer: { h1: "Transfer your account to GFX", sent: "I've sent it — verify me →" },
  how: "How does this work?",
  discordLabel: "Universe Unlimited Discord",
  discordPrep:
    "Have your ACCM User ID ready. In the server, go to #verify. Never share your password, OTP, or ID documents.",
  faq: [
    { q: "Do I need an ACCM account for the Academy?", a: "Yes. The Academy is for members: register or transfer to GFX, then verify." },
    {
      q: "How do I get verified?",
      a: "After you register, tap \"Done — verify me\". Log in with your Academy account and link your ACCM account. Only your email is needed. If we can't find you yet, submit a request for review.",
      ib: true,
    },
    {
      q: "Already with ACCM under a different IB?",
      a: "Tap \"Transfer\" and email ACCM using the template. Don't open a second account. We can't promise how long the transfer will take — timing depends on ACCM.",
      ib: true,
    },
    {
      q: "ACCM not available in your country?",
      a: "We can't give you access right now. Don't use a VPN or a false address.",
    },
    {
      q: "What is the minimum deposit?",
      a: "No minimum deposit to get verified with GFX. If you trade, start with a cents account, small money you can afford to lose, max 1% risk, always with a stop loss.",
    },
    { q: "Is ACCM licensed?", a: NEUTRAL_LICENSING_TEXT },
    {
      q: "What is a cents account?",
      a: "A real-money account with the balance in cents, so your stake stays small while you learn. Losses are still real.",
    },
    { q: "Do I need a demo?", a: "It isn't required. A demo inside the MT5 app is optional if you just want to learn the buttons." },
    { q: "Is profit guaranteed?", a: "No. Many traders lose money. Start small, max 1% risk, always with a stop loss." },
  ],
};

/** Invitation-code chip labels (the 5-tick self-check strings were removed with the ACCM-first gate). */
export const CODE_CHIP_UI = {
  tl: { copied: "Copied! ✓", manual: "Long-press para i-copy" },
  en: { copied: "Copied! ✓", manual: "Long-press to copy" },
} as const;

/** id of the "Paano ito gumagana?" expander on /accm (holds the Discord #verify prep). Lessons deep-link here. */
export const ACCM_DISCORD_ID = "discord";
/** Academy lesson help link (P3-13): deep-links to the Discord prep on /accm. Same label on every lesson. */
export const LESSON_DISCORD_LINK = "Paano sumali sa Universe Unlimited Discord →";
export const LESSON_DISCORD_HREF = `/accm#${ACCM_DISCORD_ID}` as const;
