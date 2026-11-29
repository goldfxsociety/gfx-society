import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SPEC_RISK_LINE } from "../src/copy";
import { DiscordCode, DiscordError, Perm } from "../src/discord";
import { BOT, BOT_VOICE, reviewChannelOverwrites } from "../src/perms";
import {
  BASE_ROLES,
  ChannelType,
  channelPlanLabel,
  ensureVoiceRiskLine,
  executePlan,
  formatRiskLinePlan,
  type GuildRole,
  type GuildState,
  inspectVoiceRiskLine,
  knownGuildState,
  permissionMatrix,
  planSetup,
  PRO_INDICATOR_LIVE_NAME,
  resolveOverwrites,
  roleOrderWarnings,
  type SetupApi,
  type SetupIds,
  type SetupMessage,
  type SetupResult,
} from "../src/setup";

const ids: SetupIds = {
  guildId: "1572501982944559124",
  botUserId: "1573941065491152956",
  botRoleId: "BOT_MANAGED_ROLE",
  coachMikeUserIds: ["1317701669768925188", "1417055027121619004"],
  benUserId: "502826848812531712",
};

const HIDDEN_CATEGORIES = ["COMMUNITY", "VIP", "IB LEADERS", "ADMIN", "REVIEWS"];
const hasBit = (allow: string, bit: bigint) => (BigInt(allow) & bit) === bit;

describe("setup-server --dry-run plan", () => {
  const plan = planSetup(knownGuildState(ids.guildId, ids.botUserId), ids);
  const matrix = Object.fromEntries(permissionMatrix(plan).map((m) => [m.channel, m]));

  it("creates every spec role and channel from scratch; the managed 'UU Bot' role is untouched", () => {
    expect(plan.roles.map((r) => [r.name, r.action])).toEqual(BASE_ROLES.map((n) => [n, "create"]));
    expect(BASE_ROLES).toEqual(["Unverified", "FREE", "VIP", "Sub-IB", "Coach", "Admin / Mod", "Line: Coach Mike", "Line: Ben"]);
    expect(plan.roles.some((r) => r.name === "UU Bot")).toBe(false);
    expect(plan.channels.map((c) => c.name)).toEqual([
      "start-here", "verify", "education", "community", "market-talk", PRO_INDICATOR_LIVE_NAME, "ai-signals", "pro-indicator-guide", "sub-ib-leaders", "admin-log", "review-coach-mike", "review-gfx",
    ]);
    expect(plan.channels.every((c) => c.action === "create")).toBe(true);
  });

  it("existing default categories/channels are left in place and View is denied for @everyone + Unverified", () => {
    expect(plan.lockExisting.map((l) => l.name).sort()).toEqual(["General", "Text Channels", "Voice Channels", "general"].sort());
    for (const l of plan.lockExisting) {
      expect(l.access).toEqual([
        { target: { kind: "bot" }, allow: BOT, deny: "0" },
        { target: { kind: "role", name: "Unverified" }, allow: "0", deny: (1n << 10n).toString() },
        { target: { kind: "everyone" }, allow: "0", deny: (1n << 10n).toString() },
      ]);
    }
    // Nothing in the plan deletes or renames them (risk-line copy may mention "delete").
    const actions = [...plan.roles, ...plan.categories, ...plan.channels].map((x) => x.action);
    expect(actions.every((a) => a === "create" || a === "exists")).toBe(true);
    expect(plan.lockExisting.map((l) => l.name).sort()).toEqual(["General", "Text Channels", "Voice Channels", "general"].sort());
  });

  it("Unverified sees ONLY #start-here and #verify", () => {
    const seen = Object.values(matrix).filter((m) => m.viewers.includes("Unverified") || m.viewers.includes("@everyone")).map((m) => m.channel);
    expect(seen).toEqual(["#start-here", "#verify"]);
  });

  it("permission matrix matches the spec", () => {
    expect(matrix["#verify"]!.viewers).toEqual(expect.arrayContaining(["Unverified", "FREE", "VIP"]));
    expect(matrix["#verify"]!.writers).toEqual(["bot"]); // buttons only
    for (const ch of ["#education", "#community", "#market-talk"]) {
      expect(matrix[ch]!.viewers).toEqual(expect.arrayContaining(["FREE", "VIP"]));
      expect(matrix[ch]!.viewers).not.toContain("Unverified");
    }
    const live = `#${PRO_INDICATOR_LIVE_NAME}`;
    expect(matrix[live]!.viewers).toContain("VIP");
    expect(matrix[live]!.viewers).toContain("Sub-IB");
    expect(matrix[live]!.viewers).not.toContain("FREE");
    expect(matrix[live]!.viewers).not.toContain("Unverified");
    expect(matrix["#ai-signals"]!.viewers).toContain("VIP");
    expect(matrix["#ai-signals"]!.viewers).toContain("Sub-IB");
    expect(matrix["#ai-signals"]!.viewers).not.toContain("FREE");
    expect(matrix["#pro-indicator-guide"]!.viewers).toContain("VIP");
    expect(matrix["#pro-indicator-guide"]!.viewers).toContain("Sub-IB");
    expect(matrix["#pro-indicator-guide"]!.viewers).not.toContain("FREE");
    expect(plan.channels.find((c) => c.key === "ai_signals")!.topic).toBe("Education lang, not financial advice. Max 1% risk per trade.");
    expect(plan.channels.find((c) => c.key === "pro_indicator")!.topic).toBeUndefined();
    expect(matrix["#sub-ib-leaders"]!.viewers.sort()).toEqual(["Admin / Mod", "Coach", "Sub-IB", "bot"].sort());
    expect(matrix["#admin-log"]!.viewers.sort()).toEqual(["Admin / Mod", "bot"]);
    expect(matrix["#review-coach-mike"]!.viewers.sort()).toEqual(["Admin / Mod", "Coach", "bot", "user:1317701669768925188", "user:1417055027121619004"].sort());
    expect(matrix["#review-gfx"]!.viewers.sort()).toEqual(["Admin / Mod", "Coach", "bot", "user:502826848812531712"].sort());
  });

  it("both Coach Mike accounts get Coach; Ben gets Admin / Mod; still ONE Coach Mike line/channel", () => {
    expect(plan.memberRoles).toEqual([
      { userId: "1317701669768925188", role: "Coach" },
      { userId: "1417055027121619004", role: "Coach" },
      { userId: "502826848812531712", role: "Admin / Mod" },
    ]);
    expect(plan.channels.filter((c) => c.name.startsWith("review-coach")).length).toBe(1);
    expect(plan.roles.filter((r) => r.name.startsWith("Line: Coach")).length).toBe(1);
  });

  it("is idempotent: a second plan against the created state creates nothing", () => {
    const state = knownGuildState(ids.guildId, ids.botUserId);
    let n = 0;
    const roles: GuildRole[] = [...state.roles, ...BASE_ROLES.map((name) => ({ id: String(900000000000000000n + BigInt(++n)), name, position: 1 }))];
    const channels = [...state.channels, ...plan.categories.map((c) => ({ id: String(910000000000000000n + BigInt(++n)), name: c.name, type: ChannelType.CATEGORY })), ...plan.channels.map((c) => ({ id: String(920000000000000000n + BigInt(++n)), name: c.name, type: c.type }))];
    const again = planSetup({ roles, channels }, ids);
    expect(again.roles.every((r) => r.action === "exists")).toBe(true);
    expect(again.channels.every((c) => c.action === "exists")).toBe(true);
    expect(again.lockExisting.map((l) => l.name).sort()).toEqual(["General", "Text Channels", "Voice Channels", "general"].sort());
  });

  it("dry-run labels 🔴 pro-indicator-live as a voice channel (type 2)", () => {
    const ch = plan.channels.find((c) => c.key === "pro_indicator")!;
    expect(ch.type).toBe(ChannelType.VOICE);
    expect(channelPlanLabel(ch)).toBe(`${PRO_INDICATOR_LIVE_NAME}  (voice, type 2)`);
    expect(channelPlanLabel(ch)).not.toMatch(/^#/);
    const signals = plan.channels.find((c) => c.key === "ai_signals")!;
    expect(channelPlanLabel(signals)).toContain("#ai-signals");
    expect(channelPlanLabel(signals)).toContain("topic:");
    expect(channelPlanLabel(signals)).not.toContain("voice");
  });

  it("dry-run plan describes the voice-channel risk-line step", () => {
    expect(plan.riskLine).toMatchObject({
      channelKey: "pro_indicator",
      name: PRO_INDICATOR_LIVE_NAME,
      type: ChannelType.VOICE,
    });
    const lines = formatRiskLinePlan(plan.riskLine);
    expect(lines[0]).toBe(`Risk line (${PRO_INDICATOR_LIVE_NAME}, voice, type 2):`);
    expect(lines.join("\n")).toContain(SPEC_RISK_LINE);
    expect(lines.join("\n")).toMatch(/Would post a bot copy if none exists/);
    expect(lines.join("\n")).toMatch(/Would skip if a bot-authored verbatim line is already present/);
    expect(lines.join("\n")).toMatch(/Would not delete staff messages/);
    const skipped = formatRiskLinePlan(plan.riskLine, { action: "skip", reason: "exists", messageId: "MSG_BOT" });
    expect(skipped.at(-1)).toBe("  Would skip (bot message MSG_BOT already has the verbatim line).");
    const staffOnly = formatRiskLinePlan(plan.riskLine, { action: "post", reason: "staff-only" });
    expect(staffOnly.at(-1)).toContain("Would post a bot copy (only a staff message currently has the verbatim line");
    const script = readFileSync(new URL("../scripts/setup-server.ts", import.meta.url), "utf8");
    expect(script).toContain("channelPlanLabel");
    expect(script).toContain("formatRiskLinePlan");
    expect(script).toContain("inspectVoiceRiskLine");
  });
});

describe("role order warning", () => {
  it("warns (never reorders) when 'UU Bot' sits below a role the bot must assign", () => {
    const roles: GuildRole[] = [
      { id: ids.guildId, name: "@everyone", position: 0 },
      { id: "1", name: "UU Bot", position: 2, managed: true, tags: { bot_id: ids.botUserId } },
      { id: "2", name: "FREE", position: 1 },
      { id: "3", name: "VIP", position: 3 },
      { id: "4", name: "Line: Ben", position: 4 },
    ];
    const w = roleOrderWarnings(roles, ids.botUserId);
    expect(w).toHaveLength(1);
    expect(w[0]).toContain("'UU Bot' sits below");
    expect(w[0]).toContain("VIP, Line: Ben");
    expect(w[0]).not.toContain("FREE,");
    expect(w[0]).toContain("drag 'UU Bot' ABOVE");
    expect(roleOrderWarnings(roles.map((r) => (r.name === "UU Bot" ? { ...r, position: 10 } : r)), ids.botUserId)).toEqual([]);
    const legacy = roles.map((r) => (r.name === "Line: Ben" ? { ...r, name: "Line: GFX" } : r));
    const lw = roleOrderWarnings(legacy, ids.botUserId);
    expect(lw).toHaveLength(1);
    expect(lw[0]).toContain("VIP, Line: GFX");
  });

  it("executePlan (fake API) creates everything, locks defaults, assigns member roles, and re-checks role order", async () => {
    const plan = planSetup(knownGuildState(ids.guildId, ids.botUserId), ids);
    let n = 0;
    const created: string[] = [];
    const puts: Array<{ channelId: string; id: string; deny: string }> = [];
    const memberRoles: string[] = [];
    const api: SetupApi = {
      createRole: async (name) => (created.push(`role:${name}`), { id: String(930000000000000000n + BigInt(++n)) }),
      createChannel: async (b) => (created.push(`${b.type === ChannelType.CATEGORY ? "cat" : "ch"}:${b.name}`), { id: String(940000000000000000n + BigInt(++n)) }),
      putOverwrite: async (channelId, o) => void puts.push({ channelId, id: o.id, deny: o.deny }),
      addMemberRole: async (u, r) => (memberRoles.push(`${u}:${r}`), u !== "1417055027121619004"), // second coach not joined yet
      // Simulate a misordered bot role after creation.
      listRoles: async () => [
        { id: "b", name: "UU Bot", position: 1, managed: true, tags: { bot_id: ids.botUserId } },
        { id: "v", name: "VIP", position: 5 },
      ],
      listMessages: async () => [],
      createMessage: async () => ({ id: "RISK_LINE_MSG" }),
    };
    const res = await executePlan(plan, ids, api);
    expect(created.filter((c) => c.startsWith("role:"))).toHaveLength(8);
    expect(created).toContain("role:Line: Ben");
    expect(created).not.toContain("role:Line: GFX");
    expect(created.filter((c) => c.startsWith("ch:"))).toHaveLength(12);
    expect(created.some((c) => /general|Text Channels|Voice Channels/.test(c))).toBe(false);
    for (const id of ["DEFAULT_TEXT_CATEGORY", "DEFAULT_VOICE_CATEGORY", "DEFAULT_GENERAL_TEXT", "DEFAULT_GENERAL_VOICE"]) {
      const p = puts.filter((x) => x.channelId === id);
      // Bot allow first, Unverified next, @everyone last — denying @everyone first was the live 403/50001.
      expect(p.map((x) => x.id)).toEqual([ids.botRoleId, res.roleIds.Unverified, ids.guildId]);
      expect(p.filter((x) => x.id !== ids.botRoleId).every((x) => (BigInt(x.deny) & Perm.VIEW_CHANNEL) === Perm.VIEW_CHANNEL)).toBe(true);
      expect(p.find((x) => x.id === ids.botRoleId)?.deny).toBe("0");
    }
    expect(memberRoles).toEqual([
      `1317701669768925188:${res.roleIds.Coach}`,
      `1417055027121619004:${res.roleIds.Coach}`,
      `502826848812531712:${res.roleIds["Admin / Mod"]}`,
    ]);
    expect(res.warnings.some((w) => w.includes("1417055027121619004 is not in the server"))).toBe(true);
    expect(res.warnings.some((w) => w.includes("'UU Bot' sits below") && w.includes("VIP"))).toBe(true);
    // Review channel for Coach Mike lets BOTH accounts in; the bot uses its managed role when botRoleId is set.
    const ow = resolveOverwrites(plan.channels.find((c) => c.key === "review_coach_mike")!.access, res.roleIds, ids);
    expect(ow.filter((o) => o.type === 1).map((o) => o.id).sort()).toEqual(["1317701669768925188", "1417055027121619004"].sort());
    expect(ow.find((o) => o.id === ids.botRoleId)).toMatchObject({ type: 0, allow: BOT, deny: "0" });
  });
});

describe("bot access on hidden categories and channels", () => {
  const plan = planSetup(knownGuildState(ids.guildId, ids.botUserId), ids);

  it("grants the bot View and Manage Channels on every hidden category", () => {
    const hidden = plan.categories.filter((c) => c.name !== "START");
    expect(hidden.map((c) => c.name)).toEqual(HIDDEN_CATEGORIES);
    for (const c of hidden) {
      const botOw = c.access.find((o) => o.target.kind === "bot");
      expect(botOw).toBeTruthy();
      expect(hasBit(botOw!.allow, Perm.VIEW_CHANNEL)).toBe(true);
      expect(hasBit(botOw!.allow, Perm.MANAGE_CHANNELS)).toBe(true);
      expect(c.access.some((o) => o.target.kind === "everyone" && hasBit(o.deny, Perm.VIEW_CHANNEL))).toBe(true);
    }
  });

  it("grants the bot View and Manage Channels on every hidden channel, including #review-coach-mike and #review-gfx", () => {
    for (const ch of plan.channels.filter((c) => c.category !== "START")) {
      const botOw = ch.access.find((o) => o.target.kind === "bot");
      expect(botOw).toBeTruthy();
      expect(hasBit(botOw!.allow, Perm.VIEW_CHANNEL)).toBe(true);
      expect(hasBit(botOw!.allow, Perm.MANAGE_CHANNELS)).toBe(true);
    }
  });

  it("runtime #review-{line} overwrites include a bot member allow with View and Manage Channels", () => {
    const ow = reviewChannelOverwrites({
      guildId: ids.guildId,
      botUserId: ids.botUserId,
      ibUserIds: ["111"],
      coachRoleId: "coach",
      adminRoleIds: ["admin"],
    });
    const bot = ow.find((o) => o.id === ids.botUserId);
    expect(bot).toMatchObject({ type: 1, allow: BOT, deny: "0" });
    expect(hasBit(bot!.allow, Perm.VIEW_CHANNEL)).toBe(true);
    expect(hasBit(bot!.allow, Perm.MANAGE_CHANNELS)).toBe(true);
  });
});

describe("hidden-but-existing category matching", () => {
  const partial = (): GuildState => {
    const state = knownGuildState(ids.guildId, ids.botUserId);
    return {
      ...state,
      channels: [
        ...state.channels,
        { id: "START_LIVE", name: "START", type: ChannelType.CATEGORY },
        { id: "START_HERE_LIVE", name: "start-here", type: ChannelType.TEXT, parent_id: "START_LIVE" },
        { id: "VERIFY_LIVE", name: "verify", type: ChannelType.TEXT, parent_id: "START_LIVE" },
      ],
    };
  };

  const priorIds = {
    categoryIds: {
      COMMUNITY: "CAT_COMMUNITY",
      VIP: "CAT_VIP",
      "IB LEADERS": "CAT_IB",
      ADMIN: "CAT_ADMIN",
      REVIEWS: "CAT_REVIEWS",
    },
  };

  it("fails fast instead of duplicating hidden categories that are missing from the listing", () => {
    const plan = planSetup(partial(), ids);
    expect(plan.categories.find((c) => c.name === "START")).toMatchObject({ action: "exists", id: "START_LIVE" });
    expect(plan.categories.filter((c) => c.action === "create").map((c) => c.name)).toEqual(HIDDEN_CATEGORIES);
    expect(plan.blockers).toHaveLength(1);
    expect(plan.blockers[0]).toContain("COMMUNITY, VIP, IB LEADERS, ADMIN, REVIEWS");
    expect(plan.blockers[0]).toMatch(/duplicate/i);
    expect(plan.blockers[0]).toMatch(/setup\.out\.json/);
  });

  it("executePlan does not create anything when the plan is blocked", async () => {
    const plan = planSetup(partial(), ids);
    const created: string[] = [];
    const api: SetupApi = {
      createRole: async (name) => (created.push(`role:${name}`), { id: "1" }),
      createChannel: async (b) => (created.push(`ch:${b.name}`), { id: "2" }),
      putOverwrite: async () => undefined,
      addMemberRole: async () => true,
      listRoles: async () => [],
      listMessages: async () => [],
      createMessage: async () => ({ id: "x" }),
    };
    await expect(executePlan(plan, ids, api)).rejects.toThrow(/Refusing to create/);
    expect(created).toEqual([]);
  });

  it("reuses hidden category ids from setup.out.json when they are not in the listing", () => {
    const plan = planSetup(partial(), ids, priorIds);
    expect(plan.blockers).toEqual([]);
    expect(plan.categories.every((c) => c.action === "exists")).toBe(true);
    expect(plan.categories.find((c) => c.name === "COMMUNITY")).toMatchObject({ id: "CAT_COMMUNITY" });
    expect(plan.categories.find((c) => c.name === "REVIEWS")).toMatchObject({ id: "CAT_REVIEWS" });
    expect(plan.warnings.some((w) => w.includes("COMMUNITY") && w.includes("setup.out.json"))).toBe(true);
    expect(plan.channels.filter((c) => c.category === "COMMUNITY").every((c) => c.action === "create")).toBe(true);
  });

  it("reuses hidden channel ids from setup.out.json the same way", () => {
    const plan = planSetup(partial(), ids, { ...priorIds, channelIds: { education: "CH_EDU" } });
    expect(plan.blockers).toEqual([]);
    expect(plan.channels.find((c) => c.key === "education")).toMatchObject({ action: "exists", id: "CH_EDU" });
    expect(plan.channels.find((c) => c.key === "community")?.action).toBe("create");
  });

  it("still creates everything from scratch when nothing of ours exists yet", () => {
    const plan = planSetup(knownGuildState(ids.guildId, ids.botUserId), ids);
    expect(plan.blockers).toEqual([]);
    expect(plan.categories.every((c) => c.action === "create")).toBe(true);
  });
});

describe("resolveOverwrites bot target", () => {
  it("prefers the managed role overwrite when botRoleId is set", () => {
    const ow = resolveOverwrites([{ target: { kind: "bot" }, allow: BOT, deny: "0" }], {}, ids);
    expect(ow).toEqual([{ id: "BOT_MANAGED_ROLE", type: 0, allow: BOT, deny: "0" }]);
  });

  it("falls back to a bot user member overwrite without botRoleId", () => {
    const ow = resolveOverwrites([{ target: { kind: "bot" }, allow: BOT, deny: "0" }], {}, { ...ids, botRoleId: undefined });
    expect(ow).toEqual([{ id: ids.botUserId, type: 1, allow: BOT, deny: "0" }]);
  });

  it("writes the bot allow before the @everyone deny even if the access list is in the unsafe order", () => {
    const ow = resolveOverwrites(
      [
        { target: { kind: "everyone" }, allow: "0", deny: (1n << 10n).toString() },
        { target: { kind: "role", name: "Unverified" }, allow: "0", deny: (1n << 10n).toString() },
        { target: { kind: "bot" }, allow: BOT, deny: "0" },
      ],
      { Unverified: "UNVERIFIED_ROLE" },
      ids,
    );
    expect(ow.map((o) => o.id)).toEqual([ids.botRoleId, "UNVERIFIED_ROLE", ids.guildId]);
  });
});

const DEFAULT_LOCK_IDS = ["DEFAULT_TEXT_CATEGORY", "DEFAULT_VOICE_CATEGORY", "DEFAULT_GENERAL_TEXT", "DEFAULT_GENERAL_VOICE"];

function realizedState(): GuildState {
  const fresh = planSetup(knownGuildState(ids.guildId, ids.botUserId), ids);
  const state = knownGuildState(ids.guildId, ids.botUserId);
  return {
    roles: [...state.roles, ...BASE_ROLES.map((name) => ({ id: `ROLE_${name}`, name, position: 2 }))],
    channels: [
      ...state.channels,
      ...fresh.categories.map((c) => ({ id: `CAT_${c.name}`, name: c.name, type: ChannelType.CATEGORY })),
      ...fresh.channels.map((c) => ({ id: `CH_${c.key}`, name: c.name, type: c.type, parent_id: `CAT_${c.category}` })),
    ],
  };
}

function recordingApi(putOverwrite: SetupApi["putOverwrite"], addMemberRole: SetupApi["addMemberRole"] = async () => true): SetupApi & {
  created: string[];
  posts: Array<{ channelId: string; content: string }>;
  calls: string[];
  seedMessages: (channelId: string, messages: SetupMessage[]) => void;
} {
  const created: string[] = [];
  const posts: Array<{ channelId: string; content: string }> = [];
  const calls: string[] = [];
  const byChannel = new Map<string, SetupMessage[]>();
  let n = 0;
  let msgN = 0;
  return {
    created,
    posts,
    calls,
    seedMessages(channelId, messages) {
      byChannel.set(channelId, [...messages]);
    },
    createRole: async (name) => (created.push(`role:${name}`), { id: String(930000000000000000n + BigInt(++n)) }),
    createChannel: async (b) => (created.push(`${b.type === ChannelType.CATEGORY ? "cat" : "ch"}:${b.name}`), { id: String(940000000000000000n + BigInt(++n)) }),
    putOverwrite,
    addMemberRole,
    listRoles: async () => [
      { id: ids.botRoleId!, name: "UU Bot", position: 10, managed: true, tags: { bot_id: ids.botUserId } },
      { id: "v", name: "VIP", position: 5 },
    ],
    listMessages: async (channelId, query) => {
      calls.push("listMessages");
      const all = byChannel.get(channelId) ?? [];
      const start = query?.before ? all.findIndex((m) => m.id === query.before) : -1;
      const slice = start >= 0 ? all.slice(start + 1) : all;
      return slice.slice(0, query?.limit ?? slice.length);
    },
    createMessage: async (channelId, content) => {
      calls.push("createMessage");
      const id = `MSG_${++msgN}`;
      posts.push({ channelId, content });
      const list = byChannel.get(channelId) ?? [];
      list.unshift({ id, content, author: { id: ids.botUserId } });
      byChannel.set(channelId, list);
      return { id };
    },
  };
}

describe("lockExisting overwrite order keeps bot View", () => {
  it("writes the bot allow before the @everyone deny so a mid-run View loss cannot happen", async () => {
    // Live bug: denying @everyone first removed the bot's only View on Text Channels, so the next PUT failed with 403/50001.
    const plan = planSetup(knownGuildState(ids.guildId, ids.botUserId), ids);
    const botCanSee = new Set(DEFAULT_LOCK_IDS);
    const puts: Array<{ channelId: string; id: string }> = [];
    const api = recordingApi(async (channelId, o) => {
      if (!botCanSee.has(channelId) && DEFAULT_LOCK_IDS.includes(channelId)) {
        throw new DiscordError(403, 50001, `PUT /channels/${channelId}/permissions/${o.id}`);
      }
      puts.push({ channelId, id: o.id });
      const denyView = (BigInt(o.deny) & Perm.VIEW_CHANNEL) === Perm.VIEW_CHANNEL;
      const allowView = (BigInt(o.allow) & Perm.VIEW_CHANNEL) === Perm.VIEW_CHANNEL;
      if (o.id === ids.botRoleId && allowView) botCanSee.add(channelId);
      else if (o.id === ids.guildId && denyView) botCanSee.delete(channelId);
    });
    const res = await executePlan(plan, ids, api);
    for (const id of DEFAULT_LOCK_IDS) {
      const p = puts.filter((x) => x.channelId === id);
      const botIdx = p.findIndex((x) => x.id === ids.botRoleId);
      const everyoneIdx = p.findIndex((x) => x.id === ids.guildId);
      expect(botIdx).toBeGreaterThanOrEqual(0);
      expect(everyoneIdx).toBeGreaterThan(botIdx);
    }
    expect(res.channelIds.verify).toBeTruthy();
  });
});

describe("per-user overwrite when the member is not in the server", () => {
  it("warns and continues on 404/10009 for Coach Mike, and a later rerun adds the overwrites once they have joined", async () => {
    // Live bug: a rerun PUT of Coach Mike's overwrites on #review-coach-mike returned 404/10009 and aborted the run.
    const plan = planSetup(realizedState(), ids);
    expect(plan.channels.find((c) => c.key === "review_coach_mike")).toMatchObject({ action: "exists", id: "CH_review_coach_mike" });
    const missing = new Set(ids.coachMikeUserIds);
    const puts: Array<{ channelId: string; id: string }> = [];
    const failing = recordingApi(async (channelId, o) => {
      if (o.type === 1 && missing.has(o.id)) {
        throw new DiscordError(404, DiscordCode.UNKNOWN_OVERWRITE, `PUT /channels/${channelId}/permissions/${o.id}`);
      }
      puts.push({ channelId, id: o.id });
    }, async (userId) => !missing.has(userId));
    const res = await executePlan(plan, ids, failing);
    expect(failing.created).toEqual([]);
    expect(res.warnings.filter((w) => w.includes("1317701669768925188") && w.includes("not in the server") && w.includes("later rerun"))).toHaveLength(1);
    expect(res.warnings.filter((w) => w.includes("1417055027121619004") && w.includes("not in the server") && w.includes("later rerun"))).toHaveLength(1);
    expect(res.warnings.some((w) => w.includes("1417055027121619004") && w.includes("Coach"))).toBe(true);
    // The run finished: Ben's overwrite on #review-gfx and the default locks were still applied.
    expect(puts.some((p) => p.channelId === "CH_review_gfx" && p.id === ids.benUserId)).toBe(true);
    expect(DEFAULT_LOCK_IDS.every((id) => puts.some((p) => p.channelId === id && p.id === ids.botRoleId))).toBe(true);

    const added: string[] = [];
    const ok = recordingApi(async (channelId, o) => {
      if (o.type === 1 && missing.has(o.id)) added.push(`${channelId}:${o.id}`);
    }, async () => true);
    const again = await executePlan(plan, ids, ok);
    expect(added.sort()).toEqual(["CH_review_coach_mike:1317701669768925188", "CH_review_coach_mike:1417055027121619004"].sort());
    expect(again.warnings.some((w) => w.includes("not in the server yet; skipped per-user overwrite"))).toBe(false);
  });
});


describe("pro-indicator is a VIP voice livestream", () => {
  const plan = planSetup(knownGuildState(ids.guildId, ids.botUserId), ids);
  const ch = plan.channels.find((c) => c.key === "pro_indicator")!;

  it("is a type-2 voice channel named 🔴 pro-indicator-live, with the live overwrite matrix", () => {
    expect(ch).toMatchObject({ key: "pro_indicator", name: PRO_INDICATOR_LIVE_NAME, type: ChannelType.VOICE, action: "create" });
    expect(ch.type).toBe(2);
    expect(ch.topic).toBeUndefined();
    expect(plan.channels.some((c) => c.name === "pro-indicator")).toBe(false);

    const find = (kind: string, name?: string) =>
      ch.access.find((o) => o.target.kind === kind && (name === undefined || (o.target.kind === "role" && o.target.name === name)));
    const everyone = ch.access.find((o) => o.target.kind === "everyone")!;
    const unverified = find("role", "Unverified")!;
    const free = find("role", "FREE")!;
    const vip = find("role", "VIP")!;
    const coach = find("role", "Coach")!;
    const admin = find("role", "Admin / Mod")!;
    const botOw = ch.access.find((o) => o.target.kind === "bot")!;

    expect(hasBit(everyone.deny, Perm.VIEW_CHANNEL)).toBe(true);
    expect(hasBit(unverified.deny, Perm.VIEW_CHANNEL)).toBe(true);
    expect(hasBit(free.deny, Perm.VIEW_CHANNEL)).toBe(true);

    expect(hasBit(vip.allow, Perm.VIEW_CHANNEL)).toBe(true);
    expect(hasBit(vip.allow, Perm.CONNECT)).toBe(true);
    expect(hasBit(vip.allow, Perm.READ_MESSAGE_HISTORY)).toBe(true);
    expect(hasBit(vip.deny, Perm.SPEAK)).toBe(true);
    expect(hasBit(vip.deny, Perm.STREAM)).toBe(true);
    expect(hasBit(vip.deny, Perm.SEND_MESSAGES)).toBe(true);

    for (const staff of [coach, admin]) {
      expect(hasBit(staff.allow, Perm.VIEW_CHANNEL)).toBe(true);
      expect(hasBit(staff.allow, Perm.CONNECT)).toBe(true);
      expect(hasBit(staff.allow, Perm.SPEAK)).toBe(true);
      expect(hasBit(staff.allow, Perm.STREAM)).toBe(true);
      expect(hasBit(staff.allow, Perm.SEND_MESSAGES)).toBe(true);
      expect(hasBit(staff.allow, Perm.READ_MESSAGE_HISTORY)).toBe(true);
    }

    expect(botOw.allow).toBe(BOT_VOICE);
    expect(hasBit(botOw.allow, Perm.VIEW_CHANNEL)).toBe(true);
    expect(hasBit(botOw.allow, Perm.MANAGE_CHANNELS)).toBe(true);
    expect(hasBit(botOw.allow, Perm.CONNECT)).toBe(true);
    expect(hasBit(botOw.allow, Perm.SEND_MESSAGES)).toBe(true);
    expect(hasBit(botOw.allow, Perm.MANAGE_MESSAGES)).toBe(false);
    expect(ch.name).not.toContain(SPEC_RISK_LINE);
  });

  it("creates the voice channel (not a text #pro-indicator) from scratch", async () => {
    const created: Array<{ name: string; type: number }> = [];
    const api = recordingApi(async () => undefined);
    const origCreate = api.createChannel;
    api.createChannel = async (b) => {
      created.push({ name: b.name, type: b.type });
      return origCreate(b);
    };
    await executePlan(plan, ids, api);
    expect(created.find((c) => c.name === PRO_INDICATOR_LIVE_NAME)).toEqual({ name: PRO_INDICATOR_LIVE_NAME, type: ChannelType.VOICE });
    expect(created.some((c) => c.name === "pro-indicator" || (c.name === PRO_INDICATOR_LIVE_NAME && c.type === ChannelType.TEXT))).toBe(false);
  });

  it("matches an existing live voice channel by name and does not create a text stand-in", async () => {
    const state = realizedState();
    expect(state.channels.some((c) => c.name === PRO_INDICATOR_LIVE_NAME && c.type === ChannelType.VOICE && c.id === "CH_pro_indicator")).toBe(true);
    const again = planSetup(state, ids);
    expect(again.channels.find((c) => c.key === "pro_indicator")).toMatchObject({
      action: "exists",
      id: "CH_pro_indicator",
      type: ChannelType.VOICE,
      name: PRO_INDICATOR_LIVE_NAME,
    });
    expect(again.channels.some((c) => c.name === "pro-indicator" || (c.action === "create" && c.key === "pro_indicator"))).toBe(false);

    const created: Array<{ name: string; type: number }> = [];
    const api = recordingApi(async () => undefined);
    const origCreate = api.createChannel;
    api.createChannel = async (b) => {
      created.push({ name: b.name, type: b.type });
      return origCreate(b);
    };
    await executePlan(again, ids, api);
    expect(created.some((c) => c.name === PRO_INDICATOR_LIVE_NAME || c.name === "pro-indicator")).toBe(false);
  });

  it("matches by setup.out.json id when the voice channel is not in the listing", () => {
    const again = planSetup(knownGuildState(ids.guildId, ids.botUserId), ids, { channelIds: { pro_indicator: "SAVED_VOICE_ID" } });
    expect(again.channels.find((c) => c.key === "pro_indicator")).toMatchObject({
      action: "exists",
      id: "SAVED_VOICE_ID",
      type: ChannelType.VOICE,
      name: PRO_INDICATOR_LIVE_NAME,
    });
    expect(again.channels.some((c) => c.name === "pro-indicator")).toBe(false);
  });

  it("locks a leftover text #pro-indicator instead of treating it as the livestream, and still creates the voice channel", async () => {
    const state = knownGuildState(ids.guildId, ids.botUserId);
    const withOldText: GuildState = {
      ...state,
      channels: [...state.channels, { id: "OLD_TEXT_PRO", name: "pro-indicator", type: ChannelType.TEXT }],
    };
    const again = planSetup(withOldText, ids);
    expect(again.channels.find((c) => c.key === "pro_indicator")).toMatchObject({
      action: "create",
      type: ChannelType.VOICE,
      name: PRO_INDICATOR_LIVE_NAME,
    });
    expect(again.lockExisting.find((l) => l.id === "OLD_TEXT_PRO")).toMatchObject({ name: "pro-indicator", type: ChannelType.TEXT });

    const created: Array<{ name: string; type: number }> = [];
    const api = recordingApi(async () => undefined);
    const origCreate = api.createChannel;
    api.createChannel = async (b) => {
      created.push({ name: b.name, type: b.type });
      return origCreate(b);
    };
    await executePlan(again, ids, api);
    expect(created.find((c) => c.name === PRO_INDICATOR_LIVE_NAME)?.type).toBe(ChannelType.VOICE);
    expect(created.some((c) => c.name === "pro-indicator")).toBe(false);
  });
});

describe("locking Discord defaults when they are already gone", () => {
  it("is a no-op: no error, no lock targets, and the defaults are not created", async () => {
    const fresh = knownGuildState(ids.guildId, ids.botUserId);
    const withoutDefaults: GuildState = { ...fresh, channels: [] };
    const plan = planSetup(withoutDefaults, ids);
    expect(plan.lockExisting).toEqual([]);
    expect(plan.blockers).toEqual([]);
    expect(plan.channels.every((c) => !["general", "General", "Text Channels", "Voice Channels"].includes(c.name))).toBe(true);

    const created: Array<{ name: string; type: number }> = [];
    const locked: string[] = [];
    const api = recordingApi(async (channelId) => {
      locked.push(channelId);
    });
    const origCreate = api.createChannel;
    api.createChannel = async (b) => {
      created.push({ name: b.name, type: b.type });
      return origCreate(b);
    };
    const res = await executePlan(plan, ids, api);
    expect(created.some((c) => /^(general|General|Text Channels|Voice Channels)$/.test(c.name))).toBe(false);
    expect(locked.some((id) => DEFAULT_LOCK_IDS.includes(id))).toBe(false);
    expect(res.channelIds.verify).toBeTruthy();
    expect(res.channelIds.pro_indicator).toBeTruthy();
  });
});

describe("per-user overwrite 404 codes", () => {
  it("still warns and continues on 404/10007 (unknown member)", async () => {
    const plan = planSetup(realizedState(), ids);
    const missing = ids.coachMikeUserIds[0]!;
    const api = recordingApi(async (channelId, o) => {
      if (o.type === 1 && o.id === missing) {
        throw new DiscordError(404, DiscordCode.UNKNOWN_MEMBER, `PUT /channels/${channelId}/permissions/${o.id}`);
      }
    });
    const res = await executePlan(plan, ids, api);
    expect(res.warnings.some((w) => w.includes(missing) && w.includes("not in the server yet; skipped per-user overwrite"))).toBe(true);
    expect(res.channelIds.review_coach_mike).toBe("CH_review_coach_mike");
  });

  it("does not treat 404/10003 (unknown channel) as a missing member", async () => {
    const plan = planSetup(realizedState(), ids);
    const missing = ids.coachMikeUserIds[0]!;
    const api = recordingApi(async (channelId, o) => {
      if (o.type === 1 && o.id === missing) {
        throw new DiscordError(404, DiscordCode.UNKNOWN_CHANNEL, `PUT /channels/${channelId}/permissions/${o.id}`);
      }
    });
    await expect(executePlan(plan, ids, api)).rejects.toThrow(/404\/10003/);
  });
});


const LIVE_RISK_MESSAGE: SetupMessage = {
  id: "1573974320437403671",
  content: SPEC_RISK_LINE,
  author: { id: ids.botUserId },
};
const laterStaff: SetupMessage = {
  id: "STAFF_LATER",
  content: "Going live in 5.",
  author: { id: ids.benUserId },
};

function riskApi(messages: SetupMessage[] = []) {
  const posts: Array<{ channelId: string; content: string }> = [];
  const calls: string[] = [];
  const deleted: string[] = [];
  let list = [...messages];
  let n = 0;
  const api: Pick<SetupApi, "listMessages" | "createMessage"> & {
    posts: typeof posts;
    calls: typeof calls;
    deleted: typeof deleted;
    list: SetupMessage[];
  } = {
    posts,
    calls,
    deleted,
    get list() {
      return list;
    },
    listMessages: async (_channelId, query) => {
      calls.push("listMessages");
      const start = query?.before ? list.findIndex((m) => m.id === query.before) : -1;
      const slice = start >= 0 ? list.slice(start + 1) : list;
      return slice.slice(0, query?.limit ?? slice.length);
    },
    createMessage: async (channelId, content) => {
      calls.push("createMessage");
      const id = `POSTED_${++n}`;
      posts.push({ channelId, content });
      list = [{ id, content, author: { id: ids.botUserId } }, ...list];
      return { id };
    },
  };
  return api;
}

describe("voice-channel risk line", () => {
  it("posts the verbatim risk line once when the voice chat has no matching message", async () => {
    const api = riskApi([laterStaff]);
    const res = await ensureVoiceRiskLine("CH_pro_indicator", ids.botUserId, api);
    expect(res.action).toBe("posted");
    expect(api.posts).toEqual([{ channelId: "CH_pro_indicator", content: SPEC_RISK_LINE }]);
    expect(api.posts).toHaveLength(1);
    expect(api.calls).not.toContain("pin");
    expect(api.deleted).toEqual([]);
  });

  it("does not post a second copy when a bot-authored verbatim line already exists, even with later staff messages below it", async () => {
    // Discord returns newest first: staff chat (including a staff copy of the same line) sits above the bot line.
    const staffCopy: SetupMessage = { id: "STAFF_SAME", content: SPEC_RISK_LINE, author: { id: ids.benUserId } };
    const api = riskApi([laterStaff, staffCopy, LIVE_RISK_MESSAGE]);
    const res = await ensureVoiceRiskLine("CH_pro_indicator", ids.botUserId, api);
    expect(res).toEqual({ action: "exists", messageId: LIVE_RISK_MESSAGE.id });
    expect(api.posts).toEqual([]);
    expect(api.list).toEqual([laterStaff, staffCopy, LIVE_RISK_MESSAGE]);
    expect(api.deleted).toEqual([]);
    await expect(inspectVoiceRiskLine("CH_pro_indicator", ids.botUserId, api)).resolves.toEqual({
      action: "skip",
      reason: "exists",
      messageId: LIVE_RISK_MESSAGE.id,
    });
  });

  it("posts a bot copy when only a staff message has the verbatim line, without deleting the staff message", async () => {
    const staffOnly: SetupMessage = { id: "STAFF_LINE", content: SPEC_RISK_LINE, author: { id: ids.benUserId } };
    const api = riskApi([laterStaff, staffOnly]);
    await expect(inspectVoiceRiskLine("CH_pro_indicator", ids.botUserId, api)).resolves.toEqual({
      action: "post",
      reason: "staff-only",
    });
    const res = await ensureVoiceRiskLine("CH_pro_indicator", ids.botUserId, api);
    expect(res.action).toBe("posted");
    expect(api.posts).toEqual([{ channelId: "CH_pro_indicator", content: SPEC_RISK_LINE }]);
    expect(api.list.map((m) => m.id)).toEqual(["POSTED_1", "STAFF_LATER", "STAFF_LINE"]);
    expect(api.list.find((m) => m.id === "STAFF_LINE")).toEqual(staffOnly);
    expect(api.deleted).toEqual([]);
  });

  it("posts a new bot copy when the previous bot text has drifted, leaving the drifted message and staff messages in place", async () => {
    const drifted: SetupMessage = {
      id: "DRIFTED_BOT",
      content: "Education lang ito, not financial advice.",
      author: { id: ids.botUserId },
    };
    const missing = riskApi([laterStaff]);
    const missingRes = await ensureVoiceRiskLine("CH_pro_indicator", ids.botUserId, missing);
    expect(missingRes.action).toBe("posted");
    expect(missing.posts).toEqual([{ channelId: "CH_pro_indicator", content: SPEC_RISK_LINE }]);
    expect(missing.list.map((m) => m.id)).toContain("STAFF_LATER");
    expect(missing.deleted).toEqual([]);

    const driftedApi = riskApi([laterStaff, drifted]);
    await expect(inspectVoiceRiskLine("CH_pro_indicator", ids.botUserId, driftedApi)).resolves.toEqual({
      action: "post",
      reason: "drifted",
    });
    const driftedRes = await ensureVoiceRiskLine("CH_pro_indicator", ids.botUserId, driftedApi);
    expect(driftedRes.action).toBe("posted");
    expect(driftedApi.posts).toEqual([{ channelId: "CH_pro_indicator", content: SPEC_RISK_LINE }]);
    expect(driftedApi.list.map((m) => m.id)).toEqual(["POSTED_1", "STAFF_LATER", "DRIFTED_BOT"]);
    expect(driftedApi.list.find((m) => m.id === "DRIFTED_BOT")).toEqual(drifted);
    expect(driftedApi.deleted).toEqual([]);
  });

  it("never calls a pin endpoint (Discord 50019 in voice-channel chat, even with Administrator)", async () => {
    const api = riskApi([]);
    await ensureVoiceRiskLine("CH_pro_indicator", ids.botUserId, api);
    expect(api.calls.every((c) => c === "listMessages" || c === "createMessage")).toBe(true);
    const src = [
      readFileSync(new URL("../src/setup.ts", import.meta.url), "utf8"),
      readFileSync(new URL("../src/discord.ts", import.meta.url), "utf8"),
      readFileSync(new URL("../scripts/setup-server.ts", import.meta.url), "utf8"),
    ].join("\n");
    expect(src).not.toMatch(/\/pins\//);
    expect(src).not.toMatch(/pinMessage/);
    expect(src).not.toMatch(/editMessage/);
  });

  it("VIP still cannot Send, Speak, or Stream; #ai-signals keeps the risk line as a topic", () => {
    const plan = planSetup(knownGuildState(ids.guildId, ids.botUserId), ids);
    const ch = plan.channels.find((c) => c.key === "pro_indicator")!;
    const vip = ch.access.find((o) => o.target.kind === "role" && o.target.name === "VIP")!;
    expect(hasBit(vip.allow, Perm.VIEW_CHANNEL)).toBe(true);
    expect(hasBit(vip.allow, Perm.READ_MESSAGE_HISTORY)).toBe(true);
    expect(hasBit(vip.deny, Perm.SEND_MESSAGES)).toBe(true);
    expect(hasBit(vip.deny, Perm.SPEAK)).toBe(true);
    expect(hasBit(vip.deny, Perm.STREAM)).toBe(true);
    expect(ch.topic).toBeUndefined();
    expect(ch.name).toBe(PRO_INDICATOR_LIVE_NAME);
    expect(ch.name).not.toContain(SPEC_RISK_LINE);
    const signals = plan.channels.find((c) => c.key === "ai_signals")!;
    expect(signals.topic).toBe(SPEC_RISK_LINE);
    expect(signals.type ?? ChannelType.TEXT).toBe(ChannelType.TEXT);
  });

  it("executePlan posts once when the line is missing and skips when a bot-authored verbatim line is already there", async () => {
    const plan = planSetup(realizedState(), ids);

    const first = recordingApi(async () => undefined);
    const created = await executePlan(plan, ids, first);
    expect(created.channelIds.pro_indicator).toBe("CH_pro_indicator");
    expect(first.posts).toEqual([{ channelId: "CH_pro_indicator", content: SPEC_RISK_LINE }]);
    expect(first.calls.filter((c) => c === "createMessage")).toHaveLength(1);
    expect(first.calls.some((c) => /pin/i.test(c))).toBe(false);

    const again = recordingApi(async () => undefined);
    again.seedMessages("CH_pro_indicator", [laterStaff, LIVE_RISK_MESSAGE]);
    await executePlan(plan, ids, again);
    expect(again.posts).toEqual([]);
    expect(again.calls.filter((c) => c === "createMessage")).toHaveLength(0);
    expect(again.calls.some((c) => /pin/i.test(c))).toBe(false);

    const staffOnly = recordingApi(async () => undefined);
    staffOnly.seedMessages("CH_pro_indicator", [
      laterStaff,
      { id: "STAFF_LINE", content: SPEC_RISK_LINE, author: { id: ids.benUserId } },
    ]);
    await executePlan(plan, ids, staffOnly);
    expect(staffOnly.posts).toEqual([{ channelId: "CH_pro_indicator", content: SPEC_RISK_LINE }]);
    expect(staffOnly.calls.filter((c) => c === "createMessage")).toHaveLength(1);
  });
});

describe("gfx line role matching", () => {
  const gfx = "Line: Ben";
  const legacy = "Line: GFX";
  const gfxId = "1573961871357124728";
  const otherId = "1573961871357124999";

  function withRoles(...extra: GuildRole[]): GuildState {
    const s = knownGuildState(ids.guildId, ids.botUserId);
    return { ...s, roles: [...s.roles, ...extra] };
  }

  it("a fresh guild plans to create 'Line: Ben'", () => {
    const plan = planSetup(knownGuildState(ids.guildId, ids.botUserId), ids);
    expect(plan.roles.find((r) => r.name === gfx)).toEqual({ name: gfx, action: "create" });
    expect(plan.roles.some((r) => r.name === legacy)).toBe(false);
    expect(BASE_ROLES).toContain(gfx);
    expect(BASE_ROLES).not.toContain(legacy);
  });

  it("matches an existing 'Line: Ben' and does not create another", () => {
    const plan = planSetup(withRoles({ id: gfxId, name: gfx, position: 5 }), ids);
    expect(plan.roles.find((r) => r.name === gfx)).toEqual({ name: gfx, action: "exists", id: gfxId });
    expect(plan.roles.filter((r) => r.name === gfx || r.name === legacy)).toHaveLength(1);
    expect(plan.warnings.some((w) => w.includes(legacy))).toBe(false);
  });

  it("reuses a legacy 'Line: GFX' without creating or renaming", () => {
    const plan = planSetup(withRoles({ id: gfxId, name: legacy, position: 5 }), ids);
    expect(plan.roles.find((r) => r.name === gfx)).toEqual({ name: gfx, action: "exists", id: gfxId });
    expect(plan.roles.some((r) => r.action === "create" && r.name === gfx)).toBe(false);
    expect(plan.warnings.some((w) => w.includes("legacy name") && w.includes(legacy) && w.includes("not renaming"))).toBe(true);
  });

  it("when both names exist, prefers 'Line: Ben' and warns about the duplicate", () => {
    const plan = planSetup(
      withRoles({ id: gfxId, name: gfx, position: 5 }, { id: otherId, name: legacy, position: 6 }),
      ids,
    );
    expect(plan.roles.find((r) => r.name === gfx)).toEqual({ name: gfx, action: "exists", id: gfxId });
    expect(plan.roles.filter((r) => r.name === gfx)).toHaveLength(1);
    expect(plan.warnings.some((w) => w.startsWith("WARNING:") && w.includes(gfx) && w.includes(legacy) && w.includes("extra role"))).toBe(true);
  });

  it("when both exist, a saved setup.out.json id wins over the canonical name", () => {
    const plan = planSetup(
      withRoles({ id: gfxId, name: gfx, position: 5 }, { id: otherId, name: legacy, position: 6 }),
      ids,
      { roleIds: { [legacy]: otherId } },
    );
    expect(plan.roles.find((r) => r.name === gfx)).toEqual({ name: gfx, action: "exists", id: otherId });
    expect(plan.warnings.some((w) => w.startsWith("WARNING:") && w.includes(otherId))).toBe(true);
  });

  it("matches a saved role id keyed as 'Line: Ben' or the legacy 'Line: GFX' key", () => {
    const state = withRoles({ id: gfxId, name: gfx, position: 5 });
    const a = planSetup(state, ids, { roleIds: { [gfx]: gfxId } });
    const b = planSetup(state, ids, { roleIds: { [legacy]: gfxId } });
    expect(a.roles.find((r) => r.name === gfx)).toEqual({ name: gfx, action: "exists", id: gfxId });
    expect(b.roles.find((r) => r.name === gfx)).toEqual({ name: gfx, action: "exists", id: gfxId });
  });

  function applyApi(roles: GuildRole[], created: string[] = []): SetupApi {
    return {
      createRole: async (name) => (created.push(name), { id: `NEW_${name}` }),
      createChannel: async (b) => ({ id: `NEW_${b.name}` }),
      putOverwrite: async () => undefined,
      addMemberRole: async () => true,
      listRoles: async () => roles,
      listMessages: async () => [],
      createMessage: async () => ({ id: "RISK_LINE_MSG" }),
    };
  }

  it("executePlan reuses a legacy 'Line: GFX' and does not create 'Line: Ben'", async () => {
    const plan = planSetup(withRoles({ id: gfxId, name: legacy, position: 5 }), ids);
    const created: string[] = [];
    const progress: SetupResult[] = [];
    const res = await executePlan(plan, ids, applyApi(withRoles({ id: gfxId, name: legacy, position: 5 }).roles, created), undefined, (partial) =>
      progress.push({ ...partial, warnings: [...partial.warnings] }),
    );
    expect(created).not.toContain(gfx);
    expect(created).not.toContain(legacy);
    expect(res.roleIds[gfx]).toBe(gfxId);
    expect(res.warnings.some((w) => w.includes("legacy name") && w.includes(legacy) && w.includes("not renaming"))).toBe(true);
    expect(progress[0]?.warnings.some((w) => w.includes("legacy name") && w.includes(legacy))).toBe(true);
    const written = JSON.parse(JSON.stringify(res)) as SetupResult;
    expect(Array.isArray(written.warnings)).toBe(true);
    expect(written.warnings.some((w) => w.includes("legacy name") && w.includes(legacy))).toBe(true);
  });

  it("executePlan persists the leftover-role warning when both 'Line: Ben' and 'Line: GFX' exist", async () => {
    const roles = withRoles({ id: gfxId, name: gfx, position: 5 }, { id: otherId, name: legacy, position: 6 }).roles;
    const plan = planSetup({ roles, channels: knownGuildState(ids.guildId, ids.botUserId).channels }, ids);
    const res = await executePlan(plan, ids, applyApi(roles));
    expect(res.warnings.some((w) => w.startsWith("WARNING:") && w.includes(gfx) && w.includes(legacy) && w.includes("extra role"))).toBe(true);
  });

  it("executePlan writes an empty warnings array when the plan and apply have none", async () => {
    const fresh = planSetup(knownGuildState(ids.guildId, ids.botUserId), ids);
    let n = 0;
    const roles: GuildRole[] = [
      ...knownGuildState(ids.guildId, ids.botUserId).roles.map((r) => (r.name === "UU Bot" ? { ...r, position: 20 } : r)),
      ...BASE_ROLES.map((name) => ({ id: String(900000000000000000n + BigInt(++n)), name, position: n })),
    ];
    const channels = [
      ...knownGuildState(ids.guildId, ids.botUserId).channels,
      ...fresh.categories.map((c) => ({ id: String(910000000000000000n + BigInt(++n)), name: c.name, type: ChannelType.CATEGORY })),
      ...fresh.channels.map((c) => ({ id: String(920000000000000000n + BigInt(++n)), name: c.name, type: c.type })),
    ];
    const plan = planSetup({ roles, channels }, ids);
    expect(plan.warnings).toEqual([]);
    const res = await executePlan(plan, ids, applyApi(roles));
    expect(res.warnings).toEqual([]);
    expect((JSON.parse(JSON.stringify(res)) as SetupResult).warnings).toEqual([]);
  });

  it("executePlan does not duplicate a role-order warning already present on the plan", async () => {
    const roles: GuildRole[] = [
      { id: ids.guildId, name: "@everyone", position: 0 },
      { id: "BOT_MANAGED_ROLE", name: "UU Bot", position: 1, managed: true, tags: { bot_id: ids.botUserId } },
      { id: gfxId, name: gfx, position: 5 },
      { id: "VIP_ROLE", name: "VIP", position: 6 },
    ];
    const plan = planSetup({ roles, channels: knownGuildState(ids.guildId, ids.botUserId).channels }, ids);
    expect(plan.warnings.filter((w) => w.includes("'UU Bot' sits below"))).toHaveLength(1);
    const res = await executePlan(plan, ids, applyApi(roles));
    expect(res.warnings.filter((w) => w.includes("'UU Bot' sits below"))).toHaveLength(1);
  });

  it("executePlan replaces a stale plan role-order warning after apply", async () => {
    const planned: GuildRole[] = [
      { id: ids.guildId, name: "@everyone", position: 0 },
      { id: "BOT_MANAGED_ROLE", name: "UU Bot", position: 1, managed: true, tags: { bot_id: ids.botUserId } },
      { id: "VIP_ROLE", name: "VIP", position: 6 },
    ];
    const after: GuildRole[] = planned.map((r) => (r.name === "UU Bot" ? { ...r, position: 20 } : r));
    const plan = planSetup({ roles: planned, channels: knownGuildState(ids.guildId, ids.botUserId).channels }, ids);
    expect(plan.warnings.some((w) => w.includes("'UU Bot' sits below"))).toBe(true);
    const res = await executePlan(plan, ids, applyApi(after));
    expect(res.warnings.some((w) => w.includes("'UU Bot' sits below"))).toBe(false);
  });
});
