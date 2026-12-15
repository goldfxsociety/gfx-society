import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadConfig } from "../src/config";
import * as C from "../src/copy";
import { Db } from "../src/db";
import { handleInteraction } from "../src/handlers";
import { CID } from "../src/payloads";
import { welcomeNewMember } from "../src/welcome";
import type { Application, Env } from "../src/types";
import { MIGRATION, readSql, TestD1 } from "./d1";
import { bmSubmit, button, clientSubmit, config, denySubmit, IDS, ibSubmit, world, type World } from "./helpers";

const { freeRole, vipRole, subIbRole, unverifiedRole } = IDS;
const EMAIL = "juan.ib@example.com";
const expectedText = (id: string) => `👋 Welcome sa UU, <@${id}>! 🎉 Intro ka muna dito, saan ka from and gaano ka na katagal nagte-trade? Guys, i-welcome natin si <@${id}>! 🙌`;

const welcomeWorld = (over: Parameters<typeof config>[0] = {}) => {
  const w = world();
  w.deps.cfg = { ...w.deps.cfg, communityChannelId: IDS.community, ...over };
  return w;
};
const appOf = (w: World, id: string) => w.d1.one<Application>("SELECT * FROM applications WHERE id = ?", id);
const posts = (w: World) => w.fake.messagesIn(IDS.community);
const rowOf = (w: World, userId = IDS.member) => w.d1.rows<{ status: string }>("SELECT status FROM welcome_posts WHERE discord_user_id = ?", userId)[0]?.status;

async function run(w: World, i: Parameters<typeof handleInteraction>[0]) {
  const r = await handleInteraction(i, w.deps, w.ctx);
  await w.ctx.flush();
  return r as any;
}
/** Approve as an Admin / Mod (can act on any card). */
const approve = (w: World, app: Application) => run(w, button(CID.approve + app.id, IDS.admin, [IDS.adminRole], app.review_channel_id!, app.review_message_id!));
async function submitFree(w: World, roles: string[] = [], userId = IDS.member) {
  const i = clientSubmit(userId, roles, { accm: "123456", type: "free", line: "2" });
  await run(w, i);
  return appOf(w, i.id);
}

let errSpy: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  errSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => errSpy.mockRestore());
const welcomeLogs = () => errSpy.mock.calls.map((c) => String(c[0])).filter((l: string) => l.includes("welcome"));

describe("AC1 + AC8 + AC9: first-time Free approval posts exactly one exact welcome", () => {
  it("posts once in #community with the exact text, pings only that member, no embeds", async () => {
    const w = welcomeWorld();
    w.fake.members.set(IDS.member, [unverifiedRole]);
    const app = await submitFree(w, [unverifiedRole]);
    expect(posts(w)).toHaveLength(0); // submitting posts nothing
    await approve(w, app);
    expect(posts(w)).toHaveLength(1);
    const msg = posts(w)[0]!;
    expect(msg.content).toBe(expectedText(IDS.member));
    expect(msg.content.split(`<@${IDS.member}>`)).toHaveLength(3); // mentioned exactly twice
    expect(msg.content).not.toContain("\n");
    expect(msg.body).toEqual({ content: expectedText(IDS.member), allowed_mentions: { parse: [], users: [IDS.member] } }); // no embeds, no components, no @everyone/@here/roles
    expect(msg.content).not.toMatch(/@everyone|@here|<@&/);
    expect(rowOf(w)).toBe("posted");
    expect(C.welcomeMessage(IDS.member)).toBe(expectedText(IDS.member));
    expect(welcomeLogs()).toEqual([]);
  });

  it("copy: one question, no guide / schedule line, none of VIP, PDE, profit, signal, demo", () => {
    const t = C.welcomeMessage("123456789012345678");
    expect(t.match(/\?/g)).toHaveLength(1);
    expect(t).not.toMatch(/vip|pde|profit|signal|demo|guide|schedule|live/i);
  });

  it("runs after the roles, DM, admin-log and card cleanup", async () => {
    const w = welcomeWorld();
    w.fake.members.set(IDS.member, []);
    const app = await submitFree(w);
    const before = w.fake.calls.length;
    await approve(w, app);
    const calls = w.fake.calls.slice(before);
    const at = (pred: (c: (typeof calls)[number]) => boolean) => calls.findIndex(pred);
    const welcomeAt = at((c) => c.path === `/channels/${IDS.community}/messages`);
    expect(welcomeAt).toBeGreaterThan(-1);
    expect(welcomeAt).toBe(calls.length - 1); // the very last Discord call
    expect(at((c) => c.method === "PUT" && c.path.includes("/roles/"))).toBeLessThan(welcomeAt);
    expect(at((c) => c.path === `/channels/${IDS.adminLog}/messages`)).toBeLessThan(welcomeAt);
    expect(at((c) => c.method === "DELETE" && c.path.includes(`/channels/${IDS.reviewGfx}/messages/`))).toBeLessThan(welcomeAt);
  });
});

describe("AC2: which approvals welcome", () => {
  it("VIP upgrade posts nothing", async () => {
    const w = welcomeWorld();
    w.d1.sqlite.exec(`INSERT INTO members (discord_user_id, accm_user_id, referring_ib_line_id, tier) VALUES ('${IDS.member}', '123456', 2, 'free')`);
    w.fake.members.set(IDS.member, [freeRole, IDS.lineGfxRole]);
    const i = clientSubmit(IDS.member, [freeRole, IDS.lineGfxRole], { accm: "123456", type: "vip", line: "2" });
    await run(w, i);
    await approve(w, appOf(w, i.id));
    expect(w.fake.members.get(IDS.member)).toContain(vipRole);
    expect(posts(w)).toHaveLength(0);
    expect(rowOf(w)).toBeUndefined();
  });

  it("Black Mamba approval posts nothing", async () => {
    const w = welcomeWorld();
    w.d1.sqlite.exec(`INSERT INTO members (discord_user_id, accm_user_id, referring_ib_line_id, tier) VALUES ('${IDS.member}', '123456', 2, 'free')`);
    w.fake.members.set(IDS.member, [freeRole, IDS.lineGfxRole]);
    const i = bmSubmit(IDS.member, [freeRole, IDS.lineGfxRole], { accm: "123456" });
    await run(w, i);
    const app = appOf(w, i.id);
    expect(app.type).toBe("bm");
    await approve(w, app);
    expect(appOf(w, i.id).status).toBe("approved");
    expect(w.fake.members.get(IDS.member)).toContain(IDS.blackMambaRole);
    expect(posts(w)).toHaveLength(0);
  });

  it("a client who becomes a Sub-IB posts nothing", async () => {
    const w = welcomeWorld();
    w.d1.sqlite.exec(`INSERT INTO members (discord_user_id, accm_user_id, referring_ib_line_id, tier) VALUES ('${IDS.member}', '123456', 2, 'free')`);
    w.fake.members.set(IDS.member, [freeRole, IDS.lineGfxRole]);
    const i = ibSubmit(IDS.member, [freeRole], { email: EMAIL, line: "2", nick: "Maria" });
    await run(w, i);
    await approve(w, appOf(w, i.id));
    expect(w.fake.members.get(IDS.member)).toContain(subIbRole);
    expect(posts(w)).toHaveLength(0);
  });

  it("a client with VIP who becomes a Sub-IB posts nothing", async () => {
    const w = welcomeWorld();
    w.fake.members.set(IDS.member, [vipRole]);
    const i = ibSubmit(IDS.member, [vipRole], { email: EMAIL, line: "2" });
    await run(w, i);
    await approve(w, appOf(w, i.id));
    expect(posts(w)).toHaveLength(0);
  });

  it("a new Sub-IB who was not a client gets exactly one welcome", async () => {
    const w = welcomeWorld();
    w.fake.members.set(IDS.member, [unverifiedRole]);
    const i = ibSubmit(IDS.member, [unverifiedRole], { email: EMAIL, line: "2", nick: "Juan IB" });
    await run(w, i);
    await approve(w, appOf(w, i.id));
    expect(w.fake.members.get(IDS.member)).toContain(subIbRole);
    expect(posts(w)).toHaveLength(1);
    expect(posts(w)[0]!.content).toBe(expectedText(IDS.member));
    expect(posts(w)[0]!.body).toEqual({ content: expectedText(IDS.member), allowed_mentions: { parse: [], users: [IDS.member] } });
    expect(rowOf(w)).toBe("posted");
  });
});

describe("AC3: nothing else posts", () => {
  it("denial posts nothing", async () => {
    const w = welcomeWorld();
    w.fake.members.set(IDS.member, []);
    const app = await submitFree(w);
    await run(w, denySubmit(app.id, IDS.admin, [IDS.adminRole], app.review_channel_id!, "other", "Hindi tugma ang User ID.", app.review_message_id!));
    expect(appOf(w, app.id).status).toBe("denied");
    expect(posts(w)).toHaveLength(0);
    expect(rowOf(w)).toBeUndefined();
  });

  it("member_left (approval after they left) posts nothing", async () => {
    const w = welcomeWorld();
    w.fake.members.set(IDS.member, []);
    const app = await submitFree(w);
    w.fake.members.delete(IDS.member);
    await approve(w, app);
    expect(appOf(w, app.id)).toMatchObject({ status: "denied", decision_reason: "member_left" });
    expect(posts(w)).toHaveLength(0);
    expect(rowOf(w)).toBeUndefined();
  });

  it("a role-assign failure posts nothing and claims nothing; the retry then welcomes once", async () => {
    const w = welcomeWorld();
    w.fake.members.set(IDS.member, []);
    const app = await submitFree(w);
    w.fake.failAddRole = true;
    await approve(w, app);
    expect(appOf(w, app.id).status).toBe("pending");
    expect(posts(w)).toHaveLength(0);
    expect(rowOf(w)).toBeUndefined();
    w.fake.failAddRole = false;
    await approve(w, appOf(w, app.id));
    expect(posts(w)).toHaveLength(1);
  });

  it("a failed IB role-assign posts nothing", async () => {
    const w = welcomeWorld();
    w.fake.members.set(IDS.member, [unverifiedRole]);
    const i = ibSubmit(IDS.member, [unverifiedRole], { email: EMAIL, line: "2" });
    await run(w, i);
    w.fake.failAddRole = true;
    await approve(w, appOf(w, i.id));
    expect(appOf(w, i.id).status).toBe("pending");
    expect(posts(w)).toHaveLength(0);
    expect(rowOf(w)).toBeUndefined();
  });

  it("the welcome is only reachable from the two approval paths (no join, submit, deny, reset or cron code calls it)", () => {
    const src = (f: string) => readFileSync(fileURLToPath(new URL(`../src/${f}`, import.meta.url)), "utf8");
    const users = readdirSync(fileURLToPath(new URL("../src", import.meta.url))).filter((f) => f.endsWith(".ts") && /welcomeNewMember/.test(src(f)));
    expect(users.sort()).toEqual(["review.ts", "welcome.ts"]);
    expect(src("review.ts").match(/welcomeNewMember\(/g)).toHaveLength(2);
  });
});

describe("AC4: once per member", () => {
  it("a double tap on Approve posts once", async () => {
    const w = welcomeWorld();
    w.fake.members.set(IDS.member, []);
    const app = await submitFree(w);
    await approve(w, app);
    const again = await approve(w, app);
    expect(again.data?.content).toBe(C.MSG.alreadyDecided);
    expect(posts(w)).toHaveLength(1);
  });

  it("two concurrent claims for the same member: exactly one wins", async () => {
    const w = welcomeWorld();
    const results = await Promise.all([w.db.claimWelcome(IDS.member, "2026-12-15T08:00:00.000Z"), w.db.claimWelcome(IDS.member, "2026-12-15T08:00:00.000Z")]);
    expect(results.filter(Boolean)).toHaveLength(1);
    await welcomeNewMember(w.deps, IDS.member, { isBot: false });
    await welcomeNewMember(w.deps, IDS.member, { isBot: false });
    expect(posts(w)).toHaveLength(0); // the row already exists, so even direct calls skip
  });

  it("calling the welcome twice for a fresh member posts once", async () => {
    const w = welcomeWorld();
    await welcomeNewMember(w.deps, IDS.member, { isBot: false });
    await welcomeNewMember(w.deps, IDS.member, { isBot: false });
    expect(posts(w)).toHaveLength(1);
  });

  it("leave, rejoin, re-approval (returning member): no second welcome", async () => {
    const w = welcomeWorld();
    w.fake.members.set(IDS.member, []);
    await approve(w, await submitFree(w));
    expect(posts(w)).toHaveLength(1);
    w.fake.members.delete(IDS.member); // leaves
    w.fake.members.set(IDS.member, []); // rejoins, no roles
    const app2 = await submitFree(w);
    expect(app2.flags).toContain("returning");
    await approve(w, app2);
    expect(appOf(w, app2.id).status).toBe("approved");
    expect(posts(w)).toHaveLength(1);
  });

  it("the dedupe row alone is enough (a leftover claim blocks a second post even without a members row)", async () => {
    const w = welcomeWorld();
    w.fake.members.set(IDS.member, []);
    w.d1.sqlite.exec(`INSERT INTO welcome_posts (discord_user_id, status) VALUES ('${IDS.member}', 'posted')`);
    await approve(w, await submitFree(w));
    expect(posts(w)).toHaveLength(0);
  });
});

describe("AC5: no backfill", () => {
  it("a member marked skipped by the seed is not welcomed on re-approval after leave and rejoin", async () => {
    const w = welcomeWorld();
    w.d1.sqlite.exec(`INSERT INTO welcome_posts (discord_user_id, status) VALUES ('${IDS.member}', 'skipped')`);
    w.fake.members.set(IDS.member, []);
    await approve(w, await submitFree(w));
    expect(posts(w)).toHaveLength(0);
    expect(rowOf(w)).toBe("skipped");
  });

  it("seed: members free/vip/sub-IB and earlier approved decision_logs become skipped; others stay unseeded; re-running is idempotent", () => {
    const d = new TestD1(false);
    const parts = MIGRATION.split("CREATE TABLE IF NOT EXISTS welcome_posts")[0]!; // 0001 + 0002 only
    d.sqlite.exec(parts);
    const M = (n: number) => `60000000000000000${n}`;
    d.sqlite.exec(`
      INSERT INTO members (discord_user_id, tier) VALUES ('${M(1)}', 'free'), ('${M(2)}', 'vip'), ('${M(3)}', 'unverified');
      INSERT INTO members (discord_user_id, tier, is_sub_ib) VALUES ('${M(4)}', 'unverified', 1);
      INSERT INTO decision_logs (action, target_discord_id) VALUES ('approved', '${M(5)}'), ('approved', '${M(5)}'), ('denied', '${M(6)}'), ('approved', NULL);
    `);
    const migration3 = readSql("migrations/0003_welcome_posts.sql");
    d.sqlite.exec(migration3);
    const seeded = () => d.rows<{ discord_user_id: string; status: string }>("SELECT discord_user_id, status FROM welcome_posts ORDER BY discord_user_id");
    expect(seeded()).toEqual([1, 2, 4, 5].map((n) => ({ discord_user_id: M(n), status: "skipped" })));
    d.sqlite.exec("UPDATE welcome_posts SET status = 'posted' WHERE discord_user_id = '" + M(1) + "'");
    d.sqlite.exec(migration3); // idempotent: neither duplicates nor overwrites
    expect(seeded()).toHaveLength(4);
    expect(seeded()[0]).toEqual({ discord_user_id: M(1), status: "posted" });
  });
});

describe("AC6: bot accounts", () => {
  it("a bot applicant is never welcomed, and no row is claimed", async () => {
    const w = welcomeWorld();
    w.fake.members.set(IDS.member, []);
    w.fake.bots.add(IDS.member);
    await approve(w, await submitFree(w));
    expect(w.fake.members.get(IDS.member)).toContain(freeRole); // approval itself is unchanged
    expect(posts(w)).toHaveLength(0);
    expect(rowOf(w)).toBeUndefined();
  });

  it("a bot applying as a new Sub-IB is never welcomed", async () => {
    const w = welcomeWorld();
    w.fake.members.set(IDS.member, [unverifiedRole]);
    w.fake.bots.add(IDS.member);
    const i = ibSubmit(IDS.member, [unverifiedRole], { email: EMAIL, line: "2" });
    await run(w, i);
    await approve(w, appOf(w, i.id));
    expect(posts(w)).toHaveLength(0);
  });
});

describe("AC7: failures never change the approval, are logged without personal data, and are not retried", () => {
  async function approvedLikeNormal(w: World, app: Application, dmsBefore = 0) {
    expect(appOf(w, app.id).status).toBe("approved");
    expect(w.fake.members.get(IDS.member)).toEqual([freeRole, IDS.lineGfxRole]);
    expect(w.fake.dms.get(IDS.member)).toEqual([C.SPEC_FREE_APPROVED]);
    expect(w.fake.messagesIn(IDS.adminLog).at(-1)?.content).toContain("APPROVED FREE");
    expect(w.fake.messages.has(app.review_message_id!)).toBe(false); // card cleanup done
    expect(appOf(w, app.id).screenshot_deleted_at).not.toBeNull();
    expect(dmsBefore).toBe(0);
  }

  for (const [label, status, code] of [["missing Send Messages (403)", 403, 50013], ["deleted channel (404)", 404, 10003]] as const) {
    it(`${label}: approval completes as normal, one personal-data-free log line, row 'failed', no retry`, async () => {
      const w = welcomeWorld();
      w.fake.members.set(IDS.member, []);
      w.fake.failPost.set(IDS.community, status);
      const app = await submitFree(w);
      const r = await approve(w, app);
      expect(r.type).toBe(6);
      await approvedLikeNormal(w, app);
      expect(posts(w)).toHaveLength(0);
      expect(rowOf(w)).toBe("failed");
      expect(welcomeLogs()).toEqual([`[uu-bot] welcome post failed: status ${status}/${code}`]);
      for (const c of errSpy.mock.calls.map((x: unknown[]) => String(x[0])).filter((l: string) => l.includes("welcome"))) {
        expect(c).not.toContain(IDS.member);
        expect(c).not.toContain(IDS.community);
        expect(c).not.toContain("Welcome sa UU");
      }
      // No retry: not from the cron, not from a repeat call, not once Discord recovers.
      const { runCron } = await import("../src/cron");
      w.fake.failPost.clear();
      await runCron(w.deps);
      await welcomeNewMember(w.deps, IDS.member, { isBot: false });
      expect(posts(w)).toHaveLength(0);
      expect(rowOf(w)).toBe("failed");
    });
  }

  it("a new Sub-IB's approval also completes when the welcome post fails", async () => {
    const w = welcomeWorld();
    w.fake.members.set(IDS.member, [unverifiedRole]);
    w.fake.failPost.set(IDS.community, 403);
    const i = ibSubmit(IDS.member, [unverifiedRole], { email: EMAIL, line: "2" });
    await run(w, i);
    const r = await approve(w, appOf(w, i.id));
    expect(r.type).toBe(6);
    expect(appOf(w, i.id).status).toBe("approved");
    expect(w.fake.dms.get(IDS.member)).toEqual([C.SPEC_IB_APPROVED_NEW]);
    expect(rowOf(w)).toBe("failed");
  });

  it("a D1 error in the welcome step (table missing) is swallowed: approval completes, one log line, no post", async () => {
    const w = welcomeWorld();
    w.fake.members.set(IDS.member, []);
    const app = await submitFree(w);
    w.d1.sqlite.exec("DROP TABLE welcome_posts");
    const r = await approve(w, app);
    expect(r.type).toBe(6);
    await approvedLikeNormal(w, app);
    expect(posts(w)).toHaveLength(0);
    expect(welcomeLogs()).toEqual(["[uu-bot] welcome skipped: non-discord error"]);
  });

  it("COMMUNITY_CHANNEL_ID unset: approval OK, no post, no row, no log", async () => {
    const w = welcomeWorld({ communityChannelId: null });
    w.fake.members.set(IDS.member, []);
    const app = await submitFree(w);
    await approve(w, app);
    await approvedLikeNormal(w, app);
    expect(w.fake.messages.size).toBeGreaterThan(0);
    expect(posts(w)).toHaveLength(0);
    expect(w.fake.calls.some((c) => c.path.includes(IDS.community))).toBe(false);
    expect(rowOf(w)).toBeUndefined();
    expect(welcomeLogs()).toEqual([]);
  });

  it("WELCOME_ENABLED = off: approval OK, no post", async () => {
    const w = welcomeWorld({ welcomeEnabled: false });
    w.fake.members.set(IDS.member, []);
    const app = await submitFree(w);
    await approve(w, app);
    await approvedLikeNormal(w, app);
    expect(posts(w)).toHaveLength(0);
    expect(rowOf(w)).toBeUndefined();
  });
});

describe("config: COMMUNITY_CHANNEL_ID and WELCOME_ENABLED", () => {
  const env = (over: Partial<Env> = {}): Env =>
    ({
      DB: {} as D1Database,
      DISCORD_APP_ID: IDS.app,
      GUILD_ID: IDS.guild,
      ADMIN_ROLE_IDS: IDS.adminRole,
      COACH_ROLE_ID: IDS.coachRole,
      UNVERIFIED_ROLE_ID: IDS.unverifiedRole,
      FREE_ROLE_ID: IDS.freeRole,
      VIP_ROLE_ID: IDS.vipRole,
      BLACK_MAMBA_ROLE_ID: IDS.blackMambaRole,
      SUB_IB_ROLE_ID: IDS.subIbRole,
      VERIFY_CHANNEL_ID: IDS.verify,
      ADMIN_LOG_CHANNEL_ID: IDS.adminLog,
      COACH_MIKE_DISCORD_USER_IDS: IDS.coach1,
      DISCORD_PUBLIC_KEY: "ab".repeat(32),
      DISCORD_BOT_TOKEN: "test-token-not-real",
      ...over,
    }) as Env;

  it("defaults: welcome on, channel from COMMUNITY_CHANNEL_ID", () => {
    expect(loadConfig(env({ COMMUNITY_CHANNEL_ID: "1573963862590361680" }))).toMatchObject({ communityChannelId: "1573963862590361680", welcomeEnabled: true });
  });
  it("unset or invalid channel id turns the welcome off and never breaks config loading", () => {
    expect(loadConfig(env()).communityChannelId).toBeNull();
    expect(loadConfig(env({ COMMUNITY_CHANNEL_ID: "not-a-channel" })).communityChannelId).toBeNull();
    expect(loadConfig(env({ COMMUNITY_CHANNEL_ID: "  " })).communityChannelId).toBeNull();
  });
  it('WELCOME_ENABLED "off" (any case) switches it off; anything else keeps it on', () => {
    expect(loadConfig(env({ WELCOME_ENABLED: "off" })).welcomeEnabled).toBe(false);
    expect(loadConfig(env({ WELCOME_ENABLED: " OFF " })).welcomeEnabled).toBe(false);
    expect(loadConfig(env({ WELCOME_ENABLED: "on" })).welcomeEnabled).toBe(true);
    expect(loadConfig(env({ WELCOME_ENABLED: "" })).welcomeEnabled).toBe(true);
  });
});

describe("D1 migration 0003 welcome_posts", () => {
  const results = (d: TestD1, file: string) =>
    readSql(file)
      .replace(/^\s*--.*$/gm, "")
      .split(";")
      .map((s) => s.trim())
      .filter(Boolean)
      .flatMap((s) => d.rows<{ check_name: string; result: string }>(s));

  it("applies twice (idempotent) and every verify check is ok", () => {
    const d = new TestD1();
    d.sqlite.exec(MIGRATION);
    const r = results(d, "sql/0003_verify.sql");
    expect(r).toHaveLength(4);
    expect(r.filter((x) => x.result !== "ok")).toEqual([]);
  });

  it("holds only user id, status and a timestamp; constraints reject bad ids, bad statuses and duplicates", () => {
    const d = new TestD1();
    expect(d.rows<{ name: string }>("SELECT name FROM pragma_table_info('welcome_posts') ORDER BY cid").map((c) => c.name)).toEqual(["discord_user_id", "status", "updated_at"]);
    const bad = (sql: string) => expect(() => d.sqlite.exec(sql)).toThrow();
    bad("INSERT INTO welcome_posts (discord_user_id, status) VALUES ('123', 'posted')");
    bad("INSERT INTO welcome_posts (discord_user_id, status) VALUES ('50000000000000000a', 'posted')");
    bad(`INSERT INTO welcome_posts (discord_user_id, status) VALUES ('${IDS.member}', 'sent')`);
    d.sqlite.exec(`INSERT INTO welcome_posts (discord_user_id, status) VALUES ('${IDS.member}', 'claimed')`);
    bad(`INSERT INTO welcome_posts (discord_user_id, status) VALUES ('${IDS.member}', 'claimed')`);
    expect(d.one<{ updated_at: string }>("SELECT updated_at FROM welcome_posts").updated_at).toMatch(/^\d{4}-\d\d-\d\dT/);
  });

  it("claim is insert-if-absent through the Db layer", async () => {
    const d = new TestD1();
    const db = new Db(d.asD1());
    expect(await db.claimWelcome(IDS.member, "2026-12-15T08:00:00.000Z")).toBe(true);
    expect(await db.claimWelcome(IDS.member, "2026-12-15T08:01:00.000Z")).toBe(false);
    await db.finishWelcome(IDS.member, "posted", "2026-12-15T08:02:00.000Z");
    await db.finishWelcome(IDS.member, "failed", "2026-12-15T08:03:00.000Z"); // only a claimed row can be finished
    expect(d.one("SELECT status, updated_at FROM welcome_posts")).toEqual({ status: "posted", updated_at: "2026-12-15T08:02:00.000Z" });
  });

  it("revert drops the table (verify then FAILs) and the migration re-applies cleanly", () => {
    const d = new TestD1();
    d.sqlite.exec(readSql("sql/0003_revert.sql"));
    expect(d.rows("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'welcome_posts'")).toEqual([]);
    const firstCheck = readSql("sql/0003_verify.sql").replace(/^\s*--.*$/gm, "").split(";")[0]!.trim();
    expect(d.rows<{ result: string }>(firstCheck)[0]!.result).toBe("FAIL");
    d.sqlite.exec(readSql("migrations/0003_welcome_posts.sql"));
    expect(results(d, "sql/0003_verify.sql").every((x) => x.result === "ok")).toBe(true);
  });
});
