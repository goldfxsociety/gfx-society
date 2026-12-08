/** Pure builders for Discord payloads (unit-tested). Never include an ACCM IB email in anything built here. */
import {
  BTN_BM,
  BTN_FREE,
  BTN_IB,
  BTN_LINE_BEN,
  BTN_LINE_NEXT,
  BTN_LINE_PREV,
  BTN_LINE_XFER,
  BTN_START,
  BTN_VIP,
  DENY_LABELS,
  MODAL,
  MSG,
  PATH,
  PATH_OPTIONS,
  PATH_PROMPT,
  PRIVACY_NOTICE,
  START_HERE_PANEL,
  TRANSFER_OPTION_LABEL,
  TRANSFER_OPTION_VALUE,
  VERIFY_PANEL,
} from "./copy";
import { ButtonStyle, CallbackType, ComponentType, EPHEMERAL, type AppType, type IbLine } from "./types";

export const CID = {
  client: "uu:client", // stale leftover custom_id
  free: "uu:free",
  vip: "uu:vip",
  bm: "uu:bm",
  ib: "uu:ib",
  start: "uu:start",
  startPick: "uu:start:pick",
  linePickBen: "uu:lp:ben:", // + kind
  linePickXfer: "uu:lp:xfer:", // + kind
  linePickSel: "uu:lp:sel:", // + kind
  linePickPage: "uu:lp:pg:", // + kind + :page
  clientSubmit: "uu:cs", // leftover in-flight Client ako modal
  freeSubmit: "uu:fs", // + optional ":{lineId}"
  vipSubmit: "uu:vs", // + optional ":{lineId}"
  bmSubmit: "uu:bs",
  ibSubmit: "uu:is", // + optional ":{lineId}"
  approve: "uu:ap:",
  deny: "uu:dn:",
  email: "uu:em:",
  denyModal: "uu:dm:",
  fAccm: "f:accm",
  fType: "f:type",
  fLine: "f:line",
  fShot: "f:shot",
  fEmail: "f:email",
  fReason: "f:reason",
  fNote: "f:note",
} as const;

/** Discord: max 25 options in a String Select. One slot is reserved for the transfer option. */
export const SELECT_MAX = 25;
export const MAX_LINES_IN_SELECT = SELECT_MAX - 1;

export const NO_MENTIONS = { parse: [] as string[] };

export function ephemeral(content: string) {
  return { type: CallbackType.CHANNEL_MESSAGE_WITH_SOURCE, data: { content, flags: EPHEMERAL, allowed_mentions: NO_MENTIONS } };
}
export function ephemeralUpdate(content: string) {
  return { type: CallbackType.UPDATE_MESSAGE, data: { content, components: [], allowed_mentions: NO_MENTIONS } };
}
export const deferEphemeral = () => ({ type: CallbackType.DEFERRED_CHANNEL_MESSAGE_WITH_SOURCE, data: { flags: EPHEMERAL } });
export const deferUpdate = () => ({ type: CallbackType.DEFERRED_UPDATE_MESSAGE });

const truncate = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1)}…`);

/** Dropdown options: Discord display names ONLY (never the IB email). Description shows the upline to tell clashes apart. */
export function lineOptions(lines: IbLine[], defaultId: number | null, byId: Map<number, IbLine>) {
  return lines.map((l) => {
    const up = l.upline_line_id ? byId.get(l.upline_line_id) : undefined;
    return {
      label: truncate(l.display_name, 100),
      value: String(l.id),
      ...(up ? { description: truncate(`Upline: ${up.display_name}`, 100) } : {}),
      ...(defaultId === l.id ? { default: true } : {}),
    };
  });
}

/** Canonical slug of Ben's line (display name is "Ben"). */
export const GFX_LINE_SLUG = "gfx";

export type LinePickKind = "free" | "vip" | "ib";
export type LinePickAction = "ben" | "xfer" | "sel" | "pg";

export function parseLinePick(customId: string | undefined): { action: LinePickAction; kind: LinePickKind; page?: number } | null {
  const m = /^uu:lp:(ben|xfer|sel|pg):(free|vip|ib)(?::(\d{1,3}))?$/.exec(customId ?? "");
  if (!m) return null;
  const action = m[1] as LinePickAction;
  const kind = m[2] as LinePickKind;
  if (action === "pg") {
    if (m[3] === undefined) return null;
    return { action, kind, page: Number(m[3]) };
  }
  return m[3] === undefined ? { action, kind } : null;
}

/** Ephemeral IB picker when the list does not fit in a modal select (25-option Discord limit). */
export function linePicker(x: { kind: LinePickKind; lines: IbLine[]; page: number; defaultLineId: number | null }, mode: "new" | "update" = "new") {
  const pages = Math.max(1, Math.ceil(x.lines.length / SELECT_MAX));
  const page = Math.min(Math.max(x.page, 0), pages - 1);
  const slice = x.lines.slice(page * SELECT_MAX, (page + 1) * SELECT_MAX);
  const byId = new Map(x.lines.map((l) => [l.id, l]));
  const gfx = x.lines.find((l) => l.slug === GFX_LINE_SLUG);
  const buttons: unknown[] = [];
  if (gfx) buttons.push({ type: ComponentType.BUTTON, style: ButtonStyle.PRIMARY, label: BTN_LINE_BEN, custom_id: `${CID.linePickBen}${x.kind}` });
  if (x.kind !== "ib") buttons.push({ type: ComponentType.BUTTON, style: ButtonStyle.SECONDARY, label: BTN_LINE_XFER, custom_id: `${CID.linePickXfer}${x.kind}` });
  const components: unknown[] = [];
  if (buttons.length) components.push({ type: ComponentType.ACTION_ROW, components: buttons });
  components.push({
    type: ComponentType.ACTION_ROW,
    components: [
      {
        type: ComponentType.STRING_SELECT,
        custom_id: `${CID.linePickSel}${x.kind}`,
        min_values: 1,
        max_values: 1,
        placeholder: MSG.linePickerPlaceholder,
        options: lineOptions(slice, x.defaultLineId, byId),
      },
    ],
  });
  if (pages > 1) {
    const nav: unknown[] = [];
    if (page > 0) nav.push({ type: ComponentType.BUTTON, style: ButtonStyle.SECONDARY, label: BTN_LINE_PREV, custom_id: `${CID.linePickPage}${x.kind}:${page - 1}` });
    if (page < pages - 1) nav.push({ type: ComponentType.BUTTON, style: ButtonStyle.SECONDARY, label: BTN_LINE_NEXT, custom_id: `${CID.linePickPage}${x.kind}:${page + 1}` });
    if (nav.length) components.push({ type: ComponentType.ACTION_ROW, components: nav });
  }
  const prompt = x.kind === "ib" ? MSG.linePickerPromptIb : MSG.linePickerPrompt;
  const content = pages > 1 ? `${prompt} (${page + 1}/${pages})` : prompt;
  const data = { content, flags: EPHEMERAL, allowed_mentions: NO_MENTIONS, components };
  return mode === "update" ? { type: CallbackType.UPDATE_MESSAGE, data } : { type: CallbackType.CHANNEL_MESSAGE_WITH_SOURCE, data };
}

export interface ClientModalInput {
  allowed: Array<"free" | "vip">;
  lines: IbLine[];
  defaultLineId: number | null;
  prefillAccm: string | null;
  /** Slash-command fallback: IB already chosen, so no dropdown in the modal. */
  fixedLineId?: number | null;
}

export function clientModal(x: ClientModalInput) {
  const byId = new Map(x.lines.map((l) => [l.id, l]));
  const vipOnly = x.allowed.length === 1 && x.allowed[0] === "vip";
  const components: unknown[] = [
    { type: ComponentType.TEXT_DISPLAY, content: PRIVACY_NOTICE },
    {
      type: ComponentType.LABEL,
      label: MODAL.accmLabel,
      description: MODAL.accmDesc,
      component: {
        type: ComponentType.TEXT_INPUT,
        custom_id: CID.fAccm,
        style: 1,
        min_length: 6,
        max_length: 6,
        required: true,
        ...(x.prefillAccm ? { value: x.prefillAccm } : {}),
      },
    },
    {
      type: ComponentType.LABEL,
      label: MODAL.typeLabel,
      ...(x.allowed.length === 1 && x.allowed[0] === "free" ? { description: MODAL.typeFreeOnlyDesc } : {}),
      component: {
        type: ComponentType.STRING_SELECT,
        custom_id: CID.fType,
        required: true,
        min_values: 1,
        max_values: 1,
        options: x.allowed.map((t) => ({
          label: t === "free" ? MODAL.typeFreeLabel : MODAL.typeVipLabel,
          value: t,
          ...(x.allowed.length === 1 ? { default: true } : {}),
        })),
      },
    },
  ];
  if (!x.fixedLineId) {
    components.push({
      type: ComponentType.LABEL,
      label: MODAL.lineLabel,
      description: MODAL.lineDesc,
      component: {
        type: ComponentType.STRING_SELECT,
        custom_id: CID.fLine,
        required: true,
        min_values: 1,
        max_values: 1,
        options: [
          ...lineOptions(x.lines.slice(0, MAX_LINES_IN_SELECT), x.defaultLineId, byId),
          { label: TRANSFER_OPTION_LABEL, value: TRANSFER_OPTION_VALUE },
        ],
      },
    });
  }
  components.push({
    type: ComponentType.LABEL,
    label: MODAL.shotLabel,
    description: vipOnly ? MODAL.shotDescVip : MODAL.shotDescFree,
    component: { type: ComponentType.FILE_UPLOAD, custom_id: CID.fShot, min_values: 1, max_values: 1, required: true, file_types: ["image"] },
  });
  return {
    type: CallbackType.MODAL,
    data: { custom_id: x.fixedLineId ? `${CID.clientSubmit}:${x.fixedLineId}` : CID.clientSubmit, title: MODAL.clientTitle, components },
  };
}


export interface LineModalInput {
  lines: IbLine[];
  defaultLineId: number | null;
  prefillAccm: string | null;
  /** Slash-command fallback: IB already chosen, so no dropdown in the modal. */
  fixedLineId?: number | null;
}

function accmField(prefillAccm: string | null) {
  return {
    type: ComponentType.LABEL,
    label: MODAL.accmLabel,
    description: MODAL.accmDesc,
    component: {
      type: ComponentType.TEXT_INPUT,
      custom_id: CID.fAccm,
      style: 1,
      min_length: 6,
      max_length: 6,
      required: true,
      ...(prefillAccm ? { value: prefillAccm } : {}),
    },
  };
}

function lineField(x: LineModalInput) {
  const byId = new Map(x.lines.map((l) => [l.id, l]));
  return {
    type: ComponentType.LABEL,
    label: MODAL.lineLabel,
    description: MODAL.lineDesc,
    component: {
      type: ComponentType.STRING_SELECT,
      custom_id: CID.fLine,
      required: true,
      min_values: 1,
      max_values: 1,
      options: [
        ...lineOptions(x.lines.slice(0, MAX_LINES_IN_SELECT), x.defaultLineId, byId),
        { label: TRANSFER_OPTION_LABEL, value: TRANSFER_OPTION_VALUE },
      ],
    },
  };
}

function shotField(description: string) {
  return {
    type: ComponentType.LABEL,
    label: MODAL.shotLabel,
    description,
    component: { type: ComponentType.FILE_UPLOAD, custom_id: CID.fShot, min_values: 1, max_values: 1, required: true, file_types: ["image"] },
  };
}

export function freeModal(x: LineModalInput) {
  const components: unknown[] = [{ type: ComponentType.TEXT_DISPLAY, content: PRIVACY_NOTICE }, accmField(x.prefillAccm)];
  if (!x.fixedLineId) components.push(lineField(x));
  return {
    type: CallbackType.MODAL,
    data: { custom_id: x.fixedLineId ? `${CID.freeSubmit}:${x.fixedLineId}` : CID.freeSubmit, title: MODAL.freeTitle, components },
  };
}

export function vipModal(x: LineModalInput) {
  const components: unknown[] = [{ type: ComponentType.TEXT_DISPLAY, content: PRIVACY_NOTICE }, accmField(x.prefillAccm)];
  if (!x.fixedLineId) components.push(lineField(x));
  components.push(shotField(MODAL.shotDescVip));
  return {
    type: CallbackType.MODAL,
    data: { custom_id: x.fixedLineId ? `${CID.vipSubmit}:${x.fixedLineId}` : CID.vipSubmit, title: MODAL.vipTitle, components },
  };
}

export function bmModal(x: { prefillAccm: string | null }) {
  return {
    type: CallbackType.MODAL,
    data: {
      custom_id: CID.bmSubmit,
      title: MODAL.bmTitle,
      components: [
        { type: ComponentType.TEXT_DISPLAY, content: PRIVACY_NOTICE },
        accmField(x.prefillAccm),
        shotField(MODAL.shotDescBm),
      ],
    },
  };
}

export function startPicker() {
  return {
    type: CallbackType.CHANNEL_MESSAGE_WITH_SOURCE,
    data: {
      content: PATH_PROMPT,
      flags: EPHEMERAL,
      allowed_mentions: NO_MENTIONS,
      components: [
        {
          type: ComponentType.ACTION_ROW,
          components: [
            {
              type: ComponentType.STRING_SELECT,
              custom_id: CID.startPick,
              min_values: 1,
              max_values: 1,
              options: PATH_OPTIONS.map((o) => ({ label: o.label, value: o.value })),
            },
          ],
        },
      ],
    },
  };
}

export function startPickReply(value: string) {
  const content = value in PATH ? PATH[value as keyof typeof PATH] : PATH.help;
  return {
    type: CallbackType.UPDATE_MESSAGE,
    data: { content, components: [], allowed_mentions: NO_MENTIONS },
  };
}

export function ibModal(x: { lines: IbLine[]; defaultLineId: number | null; fixedLineId?: number | null }) {
  const byId = new Map(x.lines.map((l) => [l.id, l]));
  const components: unknown[] = [
    { type: ComponentType.TEXT_DISPLAY, content: PRIVACY_NOTICE },
    {
      type: ComponentType.LABEL,
      label: MODAL.emailLabel,
      component: { type: ComponentType.TEXT_INPUT, custom_id: CID.fEmail, style: 1, min_length: 6, max_length: 254, required: true },
    },
  ];
  if (!x.fixedLineId) {
    components.push({
      type: ComponentType.LABEL,
      label: MODAL.uplineLabel,
      description: MODAL.lineDesc,
      component: {
        type: ComponentType.STRING_SELECT,
        custom_id: CID.fLine,
        required: true,
        min_values: 1,
        max_values: 1,
        options: lineOptions(x.lines.slice(0, SELECT_MAX), x.defaultLineId, byId),
      },
    });
  }
  return {
    type: CallbackType.MODAL,
    data: { custom_id: x.fixedLineId ? `${CID.ibSubmit}:${x.fixedLineId}` : CID.ibSubmit, title: MODAL.ibTitle, components },
  };
}

export function denyCodesFor(type: AppType): string[] {
  if (type === "ib") return ["wrong_upline", "not_tree", "duplicate_email", "other"];
  if (type === "vip") return ["wrong_ib", "not_tree", "unclear", "below_min", "duplicate", "other"];
  // free and bm: screenshot may be unclear on bm; free has no funds shot but unclear stays unused on free cards
  return ["wrong_ib", "not_tree", "unclear", "duplicate", "other"];
}

export function denyModal(appId: string, type: AppType) {
  return {
    type: CallbackType.MODAL,
    data: {
      custom_id: CID.denyModal + appId,
      title: MODAL.denyTitle,
      components: [
        {
          type: ComponentType.LABEL,
          label: MODAL.denyReasonLabel,
          component: {
            type: ComponentType.STRING_SELECT,
            custom_id: CID.fReason,
            required: true,
            min_values: 1,
            max_values: 1,
            options: denyCodesFor(type).map((c) => ({ label: DENY_LABELS[c]!, value: c })),
          },
        },
        {
          type: ComponentType.LABEL,
          label: MODAL.denyNoteLabel,
          description: MODAL.denyNoteDesc,
          component: { type: ComponentType.TEXT_INPUT, custom_id: CID.fNote, style: 2, required: false, max_length: 300 },
        },
      ],
    },
  };
}

export function reviewButtons(appId: string, type: AppType) {
  const row: unknown[] = [
    { type: ComponentType.BUTTON, style: ButtonStyle.SUCCESS, label: type === "vip" ? "Approve VIP ($50+)" : "Approve", custom_id: CID.approve + appId },
    { type: ComponentType.BUTTON, style: ButtonStyle.DANGER, label: "Deny", custom_id: CID.deny + appId },
  ];
  if (type === "ib") row.push({ type: ComponentType.BUTTON, style: ButtonStyle.SECONDARY, label: "Admin: View IB Email", custom_id: CID.email + appId });
  return [{ type: ComponentType.ACTION_ROW, components: row }];
}

export function verifyPanel() {
  return {
    content: VERIFY_PANEL,
    allowed_mentions: NO_MENTIONS,
    components: [
      {
        type: ComponentType.ACTION_ROW,
        components: [
          { type: ComponentType.BUTTON, style: ButtonStyle.PRIMARY, label: BTN_FREE, custom_id: CID.free },
          { type: ComponentType.BUTTON, style: ButtonStyle.PRIMARY, label: BTN_VIP, custom_id: CID.vip },
          { type: ComponentType.BUTTON, style: ButtonStyle.PRIMARY, label: BTN_BM, custom_id: CID.bm },
        ],
      },
      {
        type: ComponentType.ACTION_ROW,
        components: [
          { type: ComponentType.BUTTON, style: ButtonStyle.SECONDARY, label: BTN_IB, custom_id: CID.ib },
          { type: ComponentType.BUTTON, style: ButtonStyle.SECONDARY, label: BTN_START, custom_id: CID.start },
        ],
      },
    ],
  };
}

export const startHerePanel = () => ({ content: START_HERE_PANEL, allowed_mentions: NO_MENTIONS });

/** Guild slash commands. /verify-free and /verify-vip are the search fallback when there are more than 24 lines. */
export function commandDefinitions() {
  const ibOpt = (name: string, description: string) => ({ type: 3, name, description, required: true, autocomplete: true });
  return [
    { name: "uu-status", type: 1, description: "Tingnan ang status ng huling application mo (ikaw lang ang makakakita).", contexts: [0], integration_types: [0] },
    {
      name: "verify-free",
      type: 1,
      description: "Free access: hanapin ang referring IB mo kapag marami na sa list.",
      contexts: [0],
      integration_types: [0],
      options: [ibOpt("referring_ib", "Discord display name ng referring IB mo")],
    },
    {
      name: "verify-vip",
      type: 1,
      description: "VIP application: hanapin ang referring IB mo kapag marami na sa list.",
      contexts: [0],
      integration_types: [0],
      options: [ibOpt("referring_ib", "Discord display name ng referring IB mo")],
    },
    {
      name: "verify-bm",
      type: 1,
      description: "Black Mamba: FREE role muna, tapos screenshot ng bot sa MT5.",
      contexts: [0],
      integration_types: [0],
    },
    {
      name: "verify-client",
      type: 1,
      description: "Na-update: gamitin ang /verify-free, /verify-vip, o /verify-bm.",
      contexts: [0],
      integration_types: [0],
    },
    {
      name: "verify-ib",
      type: 1,
      description: "IB ako: hanapin ang upline IB mo kapag marami na sa list.",
      contexts: [0],
      integration_types: [0],
      options: [ibOpt("upline_ib", "Discord display name ng upline IB mo")],
    },
  ];
}

/** Autocomplete choices: display names only, max 25. */
export function autocompleteChoices(lines: IbLine[], query: string, includeTransfer: boolean) {
  const q = query.trim().toLowerCase();
  const hits = lines.filter((l) => !q || l.display_name.toLowerCase().includes(q)).map((l) => ({ name: truncate(l.display_name, 100), value: String(l.id) }));
  const out = includeTransfer ? [...hits.slice(0, MAX_LINES_IN_SELECT), { name: TRANSFER_OPTION_LABEL, value: TRANSFER_OPTION_VALUE }] : hits.slice(0, SELECT_MAX);
  return { type: CallbackType.AUTOCOMPLETE_RESULT, data: { choices: out } };
}

export type ReviewAction = "approve" | "deny" | "email" | "denyModal";
export function parseReviewId(customId: string | undefined): { action: ReviewAction; appId: string } | null {
  const m = /^uu:(ap|dn|em|dm):([0-9]{17,20})$/.exec(customId ?? "");
  if (!m) return null;
  const map: Record<string, ReviewAction> = { ap: "approve", dn: "deny", em: "email", dm: "denyModal" };
  return { action: map[m[1]!]!, appId: m[2]! };
}

/** Reads a value from a submitted modal by custom_id (Label → child, or Action Row → child). */
export function modalValue(components: unknown, customId: string): string | string[] | undefined {
  let found: string | string[] | undefined;
  const walk = (c: unknown): void => {
    if (found !== undefined || !c || typeof c !== "object") return;
    const o = c as { custom_id?: string; value?: string; values?: string[]; component?: unknown; components?: unknown[] };
    if (o.custom_id === customId && (o.values !== undefined || o.value !== undefined)) {
      found = o.values ?? o.value;
      return;
    }
    if (o.component) walk(o.component);
    if (Array.isArray(o.components)) o.components.forEach(walk);
  };
  (Array.isArray(components) ? components : []).forEach(walk);
  return found;
}

export const firstValue = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
