/**
 * Member-facing copy. SPEC_* blocks follow the approved verify-split plan
 * (uu-verify-split-plan.md). Transfer / deny / reset-day stay as previously signed off
 * unless the plan updates a Client ako line. Never use performance / income / win-rate claims.
 */

// ── §10 verbatim ────────────────────────────────────────────────────────────
export const SPEC_START_HERE = `Welcome sa Universe Unlimited.

Para makapasok, registered at verified ka dapat sa ACCM, under kay Coach Mike o sa sub-IB line niya.

Next step: pumunta sa #verify. I-tap ang Free access kung first time ka, o IB ako kung IB ka.`;

export const SPEC_CLIENT_AKO = `I-tap ang Client ako, tapos ihanda:

• ACCM User ID mo (6 digits)
• Screenshot ng verified status mo (pwede mong i-crop o itago ang ibang details)
• Piliin ang direct referring IB mo sa dropdown. Discord display name lang ang makikita.

Iche-check ito ng IB mo sa sarili niyang portal. Hintayin ang DM para sa result.`;

export const SPEC_IB_AKO = `I-tap ang IB ako, tapos ihanda:

• ACCM IB email mo
• Piliin ang upline IB mo sa dropdown. Discord display name lang ang makikita.

Iche-check ito ng upline mo. Kapag na-approve, gagawa ang bot ng line mo at lalabas ka sa client dropdown.`;

export const SPEC_FREE_APPROVED = `Approved ka na — FREE role mo na ito.

Pwede mo nang pasukin ang education at community channels. Start sa #newbie-path.

Kung gusto mo ng VIP (pro indicator at AI signals), balik sa #verify at i-tap ang **VIP application**. Need ng screenshot na $50 o more.

Kung may Black Mamba bot ka na sa MT5, i-tap ang **Black Mamba** at mag-upload ng screenshot na tumatakbo ito.

Education lang, not financial advice. Max 1% risk per trade.`;

export const SPEC_VIP_APPROVED = `VIP ka na. Bukas na sa'yo ang #🔴 pro-indicator-live at #ai-signals.

Monthly ang VIP: sa 1st, bumabalik sa FREE, unless mag-reverify ka sa huling 7 araw bago mag-1st (VIP application + $50 proof).

Education lang, not financial advice. Max 1% risk per trade.`;

export const SPEC_BM_APPROVED = `Approved ka na sa Black Mamba. Bukas na sa'yo ang <#1576467626065002537> at <#1576467630481473596>.

Ang access na ito ay hiwalay sa VIP, at hindi ito kasama sa monthly VIP reset.

Education lang, not financial advice.`;

export const SPEC_IB_APPROVED_NEW = `Approved ka na bilang IB. May Sub-IB role ka na, at may sarili ka nang review channel. Lalabas ka na sa client dropdown.

May FREE role ka na rin. Makikita mo na ang VIP channels (pro indicator at AI signals), read-only. Hindi ito kasama sa monthly VIP reset.

I-share sa clients mo ang invite: https://discord.gg/5HnHAhWjU
Sabihin na pumunta sila sa #start-here, tapos i-tap ang **Free access** sa #verify.

Education lang, not financial advice.`;

export const SPEC_IB_APPROVED_FROM_CLIENT = `Approved ka na bilang IB. May Sub-IB role ka na, at may sarili ka nang review channel. Lalabas ka na sa client dropdown.

FREE o VIP role mo ay pareho pa rin. Kahit hindi ka VIP, makikita mo na ang VIP channels (read-only), at hindi ito kasama sa monthly VIP reset. Kung VIP ka, kasama ka pa rin sa monthly re-check ng VIP role.

I-share sa clients mo ang invite: https://discord.gg/5HnHAhWjU at ang guide sa #start-here.

Education lang, not financial advice.`;

export const SPEC_DENIED = `Hindi na-approve ang verification mo.

Dahilan: [reason]

Pwede kang mag-submit ulit kapag ready na.`;

export const SPEC_REMINDER = `Paalala: sa 1st ng susunod na buwan, babalik sa FREE ang VIP roles.

Kung gusto mong manatiling VIP, i-tap ang **VIP application** bago mag-1st. Kapag na-approve, hindi ka kasama sa reset. Screenshot lang na $50 o more ang deposit o balance mo. Pwede mong i-crop ang ibang details.`;

export const SPEC_RESET_DAY = `Nag-reset na ang VIP roles para sa buwang ito. Naka-FREE ka ulit.

Mag-reverify para maibalik ang VIP.`;

export const SPEC_TRANSFER = `Hindi ka pa under sa tree ni Coach Mike, kaya hindi ka pa makakapasok sa community.

Para makasali, mag-transfer ka under kay Ben. I-email sa csse@accmfx.com at roselle@accmfx.com, subject: For Transfer IB. IB email: goldfx.society@gmail.com.

Kapag complete na ang transfer, bumalik sa #verify at piliin si Ben sa dropdown.`;

export const SPEC_WRONG_IB = `Hindi ito ang tamang referring IB. I-submit ulit at piliin ang tamang IB sa dropdown.`;

export const SPEC_RISK_LINE = `Education lang, not financial advice. Max 1% risk per trade.`;

/** Fill the Denied DM. Admins replace [reason] before a denial is sent. */
export const deniedDm = (reason: string) => SPEC_DENIED.replace("[reason]", reason.trim());

// ── Privacy notice (Design sign-off, 22 Nov 2026 amendment; exact text) ──
export const PRIVACY_NOTICE =
  "Privacy: Ang IB na pinili mo lang ang makakakita ng proof mo (at ang upline niya hanggang kay Coach Mike kung ma-escalate). Admins lang ang makakakita ng IB email. Buburahin ang screenshot pagkatapos ng decision. Huwag mag-send ng full account statement.";

// ── Panels ──────────────────────────────────────────────────────────────────
export const START_HERE_PANEL = `${SPEC_START_HERE}\n\n${PRIVACY_NOTICE}`;
export const VERIFY_PANEL = `Paano mag-verify sa Universe Unlimited

🆓 Free access — ilagay ang ACCM User ID mo (6 digits) at piliin ang IB mo. Walang screenshot ng funds. Kapag approved, FREE ka na at makikita mo na ang community channels.

💎 VIP application — para sa may FREE role na. Mag-upload ng screenshot na $50 o more ang deposit o balance. Dito ang access sa pro indicator at AI signals. Monthly re-check ito.

🐍 Black Mamba — para sa may FREE role na, at may Black Mamba bot na sa MT5. Mag-upload ng screenshot na tumatakbo ang bot. Kapag approved, makikita mo na ang Black Mamba chat at voice.

🤝 IB ako — ACCM IB email + upline mo. Kapag approved, may line at review channel ka na. Makikita mo na rin ang VIP channels (read-only). Hindi ito kasama sa monthly VIP reset.

❓ Saan ako magsisimula? — hindi sure? I-tap, ikaw lang ang makakakita ng sagot.

Iche-check ito ng IB mo. Hintayin ang DM para sa result. Buksan ang DMs mo sa Universe Bot.

${PRIVACY_NOTICE}

Education lang, not financial advice.`;
export const BTN_CLIENT = "Client ako"; // stale; kept so a leftover custom_id can be named in logs
export const BTN_FREE = "🆓 Free access";
export const BTN_VIP = "💎 VIP application";
export const BTN_BM = "🐍 Black Mamba";
export const BTN_IB = "🤝 IB ako";
export const BTN_START = "❓ Saan ako magsisimula?";
export const BTN_LINE_BEN = "Line ni Ben";
export const BTN_LINE_XFER = "Wala sa list / ibang IB";
export const BTN_LINE_PREV = "← Dati";
export const BTN_LINE_NEXT = "Susunod →";

// ── Dropdown ────────────────────────────────────────────────────────────────
export const TRANSFER_OPTION_LABEL = "Wala sa list / ibang IB (not under Coach Mike)";
export const TRANSFER_OPTION_VALUE = "other";

export const PATH_PROMPT = "Saan ka ba sa flow? I-tap ang bagay na totoo sa'yo. Ikaw lang ang makakakita nito.";

export const PATH = {
  noaccm: `Huwag muna mag-verify. Mag-register ka muna sa ACCM, hintayin ang verified status, tapos saka i-tap ang **Free access**.

• May IB kang nag-invite? Gamitin ang register link niya.
• Wala ka pang IB? Register under kay Ben: https://accm.global/account/register?shareUserSetId=3a59d46d63f04393b

Education lang, not financial advice.`,
  first: `I-tap ang **Free access**. Ilagay ang ACCM User ID mo (6 digits) at piliin ang IB mo. Walang screenshot ng funds.

Hintayin ang DM. Buksan ang DMs mo sa Universe Bot.`,
  vip: `Kung wala ka pang FREE role, i-tap muna ang **Free access**.

Kung FREE ka na, i-tap ang **VIP application** at mag-upload ng screenshot na $50 o more.

Education lang, not financial advice.`,
  bm: `Kung wala ka pang FREE role, i-tap muna ang **Free access**.

Kung FREE ka na, i-tap ang **Black Mamba**. Mag-upload ng screenshot ng Black Mamba bot na tumatakbo sa MT5. Pwede mong i-crop ang ibang details.

Education lang, not financial advice.`,
  transfer: SPEC_TRANSFER,
  ib: `I-tap ang **IB ako**. Ilagay ang ACCM IB email mo at piliin ang upline mo.

Kapag approved, may line ka na, at makikita mo na ang VIP channels (read-only). Hindi ito kasama sa monthly VIP reset.`,
  help: `Pending: i-type ang /uu-status, at hintayin ang DM. Huwag mag-submit ulit.

VIP reverify: sa huling 7 araw bago mag-1st, i-tap ang **VIP application**.

Mali ang IB, at hindi pa approved: i-submit ulit at piliin ang tama.

May tanong bago mag-verify: i-message ang IB mo sa labas ng Discord. Kung FREE ka na, pwede sa #community.`,
} as const;

export const PATH_OPTIONS: Array<{ value: keyof typeof PATH; label: string }> = [
  { value: "noaccm", label: "Wala pa akong ACCM account" },
  { value: "first", label: "May ACCM na, first time" },
  { value: "vip", label: "Gusto ko mag-VIP" },
  { value: "bm", label: "Gusto ko ng Black Mamba" },
  { value: "transfer", label: "Iba ang IB ko / wala sa tree" },
  { value: "ib", label: "IB ako" },
  { value: "help", label: "Reverify, pending, o may tanong" },
];

// ── Deny reasons (rendered into [reason], except not_tree which sends the Transfer route copy) ──
export const DENY_LABELS: Record<string, string> = {
  wrong_ib: "Wrong referring IB",
  wrong_upline: "Wrong upline IB",
  not_tree: "Not under Coach Mike's tree",
  unclear: "Unclear screenshot",
  below_min: "Below $50 minimum (VIP)",
  duplicate: "Duplicate User ID",
  duplicate_email: "Duplicate IB email",
  other: "Other",
};

export function denyReasonText(code: string, type: "free" | "vip" | "ib" | "bm", note?: string): string {
  switch (code) {
    case "wrong_ib":
      return SPEC_WRONG_IB;
    case "wrong_upline":
      return "Hindi ito ang tamang upline IB. I-submit ulit at piliin ang tamang upline sa dropdown.";
    case "unclear":
      if (type === "bm") return "Hindi clear ang Black Mamba screenshot. Mag-submit ulit ng mas clear na shot.";
      return type === "vip"
        ? "Hindi malinaw ang screenshot. Mag-submit ulit ng mas malinaw na crop na kita pa rin na $50 o more ang deposit o balance mo."
        : "Hindi malinaw ang screenshot. Mag-submit ulit ng mas malinaw na crop na kita pa rin ang verified status mo.";
    case "below_min":
      return "Hindi pa umaabot sa $50 minimum ang deposit o balance na nakita sa screenshot.";
    case "duplicate":
      return "Nagamit na ang ACCM User ID na ito ng ibang Discord account. Hindi ma-approve ang application na ito.";
    case "duplicate_email":
      return "May IB line na gamit ang ACCM IB email na ito. Hindi ma-approve ang application na ito.";
    default:
      return (note ?? "").trim();
  }
}

// ── Modal labels ────────────────────────────────────────────────────────────
export const MODAL = {
  clientTitle: "Client ako",
  freeTitle: "Free access",
  vipTitle: "VIP application",
  bmTitle: "Black Mamba",
  ibTitle: "IB ako",
  accmLabel: "ACCM User ID",
  accmDesc: "6 digits",
  typeLabel: "Request type",
  typeFreeLabel: "FREE (registered at verified sa ACCM)",
  typeVipLabel: "VIP ($50 o more na deposit o balance)",
  typeFreeOnlyDesc: "FREE muna bago VIP.",
  lineLabel: "Referring IB",
  lineDesc: "Discord display name lang ang makikita.",
  shotLabel: "Screenshot",
  // Discord Label description max is 100 chars. Adding "Buburahin ang screenshot pagkatapos ng decision."
  // would be 105 (FREE) and 118 (VIP), so it is not appended here. The sentence stays in PRIVACY_NOTICE,
  // which is shown in #start-here, the #verify panel, and as TEXT_DISPLAY at the top of both modals.
  shotDescFree: "Verified status mo. Pwede mong i-crop ang ibang details.",
  shotDescVip: "$50 o more na deposit o balance. Pwede mong i-crop ang ibang details.",
  shotDescBm: "Screenshot ng Black Mamba bot na tumatakbo sa MT5. Pwede mong i-crop ang ibang details.",
  emailLabel: "ACCM IB email",
  uplineLabel: "Upline IB",
  denyTitle: "Deny",
  denyReasonLabel: "Reason",
  denyNoteLabel: "Reason (para sa Other)",
  denyNoteDesc: "Kasama sa DM. Huwag maglagay ng amount o account details.",
} as const;

// ── Ephemeral system messages (short; one next step) ────────────────────────
export const MSG = {
  guildOnly: "Sa Universe Unlimited server lang ito gumagana.",
  wrongChannel: (ch: string) => `Gamitin ito sa <#${ch}>.`,
  error: "May error. Subukan ulit mamaya.",
  pending: "May pending ka pang application. Hintayin ang DM para sa result.",
  dailyCap: "Naabot mo na ang limit ngayong araw. Subukan ulit bukas.",
  alreadyVip: "VIP ka na. Pwede kang mag-reverify sa huling 7 araw bago mag-1st.",
  alreadyFree: "FREE ka na. Para sa VIP, i-tap ang **VIP application**. Kung may Black Mamba bot ka na sa MT5, i-tap ang **Black Mamba**.",
  alreadyBm: "May Black Mamba access ka na. Punta sa <#1576467626065002537> at <#1576467630481473596>.",
  freeFirst: "FREE muna bago VIP. I-tap muna ang **Free access**. Kapag approved ka na, saka mo i-tap ang **VIP application**.",
  freeFirstBm: "FREE muna bago Black Mamba. I-tap muna ang **Free access**. Kapag approved ka na, saka mo i-tap ang **Black Mamba**.",
  staleClient: "Na-update ang buttons. I-tap ang **Free access**, **VIP application**, o **Black Mamba**.",
  badUserId: "Ang ACCM User ID ay 6 digits. Subukan ulit.",
  badEmail: "Hindi valid ang ACCM IB email. Subukan ulit.",
  noFile: "Kailangan ng screenshot. Subukan ulit.",
  badFile: (mb: number) => `PNG, JPG o WEBP lang, hanggang ${mb} MB. Subukan ulit.`,
  pickLine: "Piliin ang IB mo sa dropdown. Subukan ulit.",
  lineGone: "Hindi na available ang IB na pinili mo. Subukan ulit.",
  linePickerPrompt: "Marami ang IB sa list. Piliin ang referring IB mo — hindi mo kailangang mag-type ng command.",
  linePickerPromptIb: "Marami ang IB sa list. Piliin ang upline IB mo — hindi mo kailangang mag-type ng command.",
  linePickerPlaceholder: "Pumili ng IB",
  alreadyIb: "May IB line ka na.",
  received: "Na-receive na ang application mo. Hintayin ang DM para sa result.",
  statusNone: "Wala ka pang application. Pumunta sa #verify.",
  statusPending: "Pending pa ang application mo. Hintayin ang DM para sa result.",
  statusApproved: "Approved ang huling application mo.",
  // Reviewer-facing
  notReviewer: "Hindi ikaw ang reviewer ng application na ito.",
  notAdmin: "Admin / Mod lang ang pwede dito.",
  selfDecision: "Hindi mo pwedeng i-decide ang sarili mong application.",
  alreadyDecided: "Na-decide na ang application na ito.",
  staleCard: "Lumipat na ang application na ito sa ibang review channel.",
  notFound: "Hindi makita ang application na ito.",
  needAdminDupUserId: "Duplicate ACCM User ID: Admin / Mod muna ang mag-review bago i-approve o i-Deny.",
  dupEmailBlocked: "Duplicate ACCM IB email: hindi gagawa ng pangalawang line. Admin: ayusin muna nang manual, o i-Deny.",
  otherNeedsNote: "Para sa Other, ilagay ang reason.",
  roleFailed: "Hindi ma-assign ang role (check bot permissions at role order). Hindi pa na-decide; subukan ulit.",
  memberLeft: "Wala na sa server ang member. Sinara ang application.",
  done: "Done.",
  noEmail: "Walang IB email sa application na ito.",
} as const;

/** Posted in #verify when a member's DMs are closed (no details, only a pointer). */
export const dmFallback = (userId: string) =>
  `<@${userId}> may update sa application mo, pero sarado ang DMs mo. I-type ang /uu-status para makita ang result.`;

/** #community auto-welcome (UU). Exactly this text, both mentions are the approved member. Nothing else is added. */
export const welcomeMessage = (userId: string) =>
  `👋 Welcome sa UU, <@${userId}>! 🎉 Intro ka muna dito, saan ka from and gaano ka na katagal nagte-trade? Guys, i-welcome natin si <@${userId}>! 🙌`;
