import { describe, expect, it } from "vitest";
import { MSG, PATH, PATH_OPTIONS, PATH_PROMPT, SPEC_BM_APPROVED, SPEC_IB_APPROVED_NEW } from "../src/copy";
import { runCron } from "../src/cron";
import { handleInteraction } from "../src/handlers";
import { CID } from "../src/payloads";
import type { Application } from "../src/types";
import { bmSubmit, button, freeSubmit, ibSubmit, IDS, select, vipSubmit, world, type World } from "./helpers";

const { freeRole, vipRole, unverifiedRole, blackMambaRole, subIbRole } = IDS;

async function flush(w: World, i: unknown) {
  const res = (await handleInteraction(i as never, w.deps, w.ctx)) as { type: number; data?: { content?: string; title?: string; components?: unknown[] } };
  await w.ctx.flush();
  return res;
}
const appOf = (w: World, id: string) => w.d1.one<Application>("SELECT * FROM applications WHERE id = ?", id);
const ephemeralText = (r: unknown) => (r as { data: { content: string } }).data.content;

describe("verify split: gates", () => {
  it("VIP or Black Mamba without FREE is rejected and creates no application row", async () => {
    const w = world();
    expect(ephemeralText(await handleInteraction(button(CID.vip, IDS.member, []), w.deps, w.ctx))).toBe(MSG.freeFirst);
    expect(ephemeralText(await handleInteraction(button(CID.bm, IDS.member, []), w.deps, w.ctx))).toBe(MSG.freeFirstBm);
    expect(ephemeralText(await flush(w, vipSubmit(IDS.member, [], { accm: "123456", line: "2" })))).toBe(MSG.freeFirst);
    expect(ephemeralText(await flush(w, bmSubmit(IDS.member, [], { accm: "123456" })))).toBe(MSG.freeFirstBm);
    expect(w.d1.one<{ n: number }>("SELECT count(*) n FROM applications").n).toBe(0);
  });

  it("Free access is rejected if already FREE; already-BM is rejected; VIP reverify window still applies", async () => {
    const w = world();
    w.d1.sqlite.exec(`INSERT INTO members (discord_user_id, accm_user_id, referring_ib_line_id, tier) VALUES ('${IDS.member}', '123456', 2, 'free')`);
    expect(ephemeralText(await handleInteraction(button(CID.free, IDS.member, [freeRole]), w.deps, w.ctx))).toBe(MSG.alreadyFree);
    expect(ephemeralText(await handleInteraction(button(CID.bm, IDS.member, [freeRole, blackMambaRole]), w.deps, w.ctx))).toBe(MSG.alreadyBm);
    expect(ephemeralText(await handleInteraction(button(CID.vip, IDS.member, [freeRole, vipRole]), w.deps, w.ctx))).toBe(MSG.alreadyVip);
    w.clock.now = new Date("2026-11-23T16:30:00.000Z");
    const open = (await handleInteraction(button(CID.vip, IDS.member, [freeRole, vipRole]), w.deps, w.ctx)) as { type: number };
    expect(open.type).toBe(9);
  });
});

describe("verify split: Free access has no screenshot", () => {
  it("posts a review card without an image, stays reviewable, and approve grants FREE only", async () => {
    const w = world();
    w.fake.members.set(IDS.member, [unverifiedRole]);
    const i = freeSubmit(IDS.member, [unverifiedRole], { accm: "123456", line: "2", nick: "Juan" });
    const ack = await flush(w, i);
    expect(ack.type).toBe(5);
    const app = appOf(w, i.id);
    expect(app).toMatchObject({ status: "pending", type: "free", accm_user_id: "123456", review_channel_id: IDS.reviewGfx, screenshot_url: null });
    const card = w.fake.messages.get(app.review_message_id!)!;
    expect(card.file).toBeUndefined();
    expect(card.content).toContain("Walang funds screenshot");
    await flush(w, button(CID.approve + app.id, IDS.ben, [IDS.adminRole], app.review_channel_id!, app.review_message_id!));
    expect(w.fake.members.get(IDS.member)).toEqual([freeRole, IDS.lineGfxRole]);
    expect(w.fake.members.get(IDS.member)).not.toContain(vipRole);
    expect(w.fake.members.get(IDS.member)).not.toContain(blackMambaRole);
  });
});

describe("verify split: Black Mamba", () => {
  it("routes to the referring IB, requires an image, approve assigns Black Mamba only (not VIP), and does not change tier", async () => {
    const w = world();
    w.d1.sqlite.exec(`INSERT INTO members (discord_user_id, accm_user_id, referring_ib_line_id, tier) VALUES ('${IDS.member}', '123456', 2, 'free')`);
    w.fake.members.set(IDS.member, [freeRole, IDS.lineGfxRole]);
    const open = (await handleInteraction(button(CID.bm, IDS.member, [freeRole]), w.deps, w.ctx)) as any;
    expect(open.type).toBe(9);
    expect(open.data.title).toBe("Black Mamba");
    expect(open.data.components).toHaveLength(3);
    expect(JSON.stringify(open)).not.toContain(CID.fLine);
    const i = bmSubmit(IDS.member, [freeRole], { accm: "123456" });
    await flush(w, i);
    const app = appOf(w, i.id);
    expect(app).toMatchObject({ status: "pending", type: "bm", target_ib_line_id: 2, review_channel_id: IDS.reviewGfx, vip_above_min: null });
    const card = w.fake.messages.get(app.review_message_id!)!;
    expect(card.file?.bytes).toBeDefined();
    expect(card.content).toContain("Black Mamba bot sa MT5");
    expect(JSON.stringify(card.components)).toContain('"label":"Approve"');
    expect(JSON.stringify(card.components)).not.toContain("Approve VIP ($50+)");
    await flush(w, button(CID.approve + app.id, IDS.ben, [IDS.adminRole], app.review_channel_id!, app.review_message_id!));
    expect(w.fake.members.get(IDS.member)).toEqual([freeRole, IDS.lineGfxRole, blackMambaRole]);
    expect(w.fake.dms.get(IDS.member)).toEqual([SPEC_BM_APPROVED]);
    expect(w.d1.one("SELECT tier, vip_above_min FROM members WHERE discord_user_id = ?", IDS.member)).toEqual({ tier: "free", vip_above_min: null });
    expect(appOf(w, i.id)).toMatchObject({ status: "approved", vip_above_min: null });
  });

  it("with FREE but no referring IB, falls back to Ben's review channel", async () => {
    const w = world();
    w.d1.sqlite.exec(`INSERT INTO members (discord_user_id, accm_user_id, referring_ib_line_id, tier) VALUES ('${IDS.member}', '123456', NULL, 'free')`);
    w.fake.members.set(IDS.member, [freeRole]);
    const i = bmSubmit(IDS.member, [freeRole], { accm: "123456" });
    await flush(w, i);
    expect(appOf(w, i.id)).toMatchObject({ type: "bm", target_ib_line_id: 2, review_channel_id: IDS.reviewGfx, status: "pending" });
  });
});

describe("verify split: in-flight Client ako + stale button", () => {
  it("pending free/vip rows stay reviewable after the button split", async () => {
    const w = world();
    w.fake.members.set(IDS.member, [unverifiedRole]);
    w.d1.sqlite.exec(
      `INSERT INTO applications (id, applicant_discord_id, type, accm_user_id, target_ib_line_id, current_reviewer_line_id, review_channel_id, review_message_id, status)
       VALUES ('700000000000000101', '${IDS.member}', 'free', '123456', 2, 2, '${IDS.reviewGfx}', '800000000000000101', 'pending')`,
    );
    await flush(w, button(CID.approve + "700000000000000101", IDS.ben, [IDS.adminRole], IDS.reviewGfx, "800000000000000101"));
    expect(appOf(w, "700000000000000101").status).toBe("approved");
    expect(w.fake.members.get(IDS.member)).toContain(freeRole);
  });
});

describe("verify split: path picker", () => {
  it("returns the seven approved texts", async () => {
    const w = world();
    const open = (await handleInteraction(button(CID.start, IDS.member, []), w.deps, w.ctx)) as any;
    expect(open.type).toBe(4);
    expect(open.data.content).toBe(PATH_PROMPT);
    expect(open.data.flags).toBe(64);
    expect(open.data.components[0].components[0].options.map((o: { value: string }) => o.value)).toEqual(PATH_OPTIONS.map((o) => o.value));
    for (const opt of PATH_OPTIONS) {
      const r = (await handleInteraction(select(CID.startPick, IDS.member, [], [opt.value]), w.deps, w.ctx)) as any;
      expect(r.type).toBe(7);
      expect(r.data.content).toBe(PATH[opt.value]);
    }
  });
});

describe("verify split: IB approve does not add VIP or Black Mamba", () => {
  it("new IB gets Sub-IB + FREE only", async () => {
    const w = world();
    w.fake.members.set(IDS.member, []);
    const sub = ibSubmit(IDS.member, [], { email: "newib@example.com", line: "2", nick: "New IB" });
    await flush(w, sub);
    const app = appOf(w, sub.id);
    await flush(w, button(CID.approve + app.id, IDS.ben, [IDS.adminRole], app.review_channel_id!, app.review_message_id!));
    const roles = w.fake.members.get(IDS.member) ?? [];
    expect(roles).toContain(subIbRole);
    expect(roles).toContain(freeRole);
    expect(roles).not.toContain(vipRole);
    expect(roles).not.toContain(blackMambaRole);
    expect(w.fake.dms.get(IDS.member)?.[0]).toBe(SPEC_IB_APPROVED_NEW);
  });
});

describe("verify split: monthly reset strips VIP only", () => {
  it("keeps FREE, Sub-IB, and Black Mamba on the 1st", async () => {
    const w = world("2026-11-30T16:05:00.000Z"); // Dec 1 00:05 Manila
    w.d1.sqlite.exec(
      `INSERT INTO members (discord_user_id, accm_user_id, referring_ib_line_id, tier, vip_above_min, vip_verified_at)
       VALUES ('${IDS.member}', '123456', 2, 'vip', 'yes', '2026-11-01T00:00:00.000Z')`,
    );
    w.d1.sqlite.exec(`INSERT INTO cron_runs (job, period_key, status) VALUES ('vip_reminder', '2026-12', 'done')`);
    w.fake.members.set(IDS.member, [freeRole, vipRole, subIbRole, blackMambaRole, IDS.lineGfxRole]);
    let s = { reset: 0 };
    for (let i = 0; i < 5; i++) {
      s = await runCron(w.deps);
      const row = w.d1.one<{ status: string } | undefined>("SELECT status FROM cron_runs WHERE job = 'vip_reset' AND period_key = '2026-12'");
      if (row?.status === "done") break;
    }
    expect(s.reset).toBeGreaterThanOrEqual(1);
    const roles = w.fake.members.get(IDS.member)!;
    expect(roles).not.toContain(vipRole);
    expect(roles).toEqual(expect.arrayContaining([freeRole, subIbRole, blackMambaRole, IDS.lineGfxRole]));
  });
});

describe("verify split: /verify-client is a stale alias", () => {
  it("does not open a modal", async () => {
    const w = world();
    const r = await handleInteraction(
      { id: "700000000000000301", application_id: IDS.app, type: 2, token: "tok", guild_id: IDS.guild, channel_id: IDS.verify, member: { user: { id: IDS.member, username: "u", global_name: null }, nick: "U", roles: [] }, data: { name: "verify-client" } },
      w.deps,
      w.ctx,
    );
    expect(ephemeralText(r)).toBe(MSG.staleClient);
  });
});
