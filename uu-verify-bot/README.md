# uu-verify-bot — Universe Unlimited Discord onboarding

The Universe Unlimited onboarding bot runs on Cloudflare Workers Free with D1. Copy and rules follow
`design/onboarding-spec.md` (the §10 member DMs are verbatim and checked by `test/copy.test.ts`).
The architecture is the same as `discord-verify-bot/`:

- HTTP interactions with Ed25519 verification (Web Crypto).
- Modals and short D1 reads are answered inline.
- Slow work (image download, review card, roles, DMs) runs in `ctx.waitUntil`.

> This is a **separate Worker and a separate Discord app**. It uses the same Cloudflare account as
> `gfx-discord-verify-bot`, but `name = "uu-verify-bot"`. Never deploy this over, or redeploy, the live PDE GFX Verifier.

## Flows

- **#verify → Client ako**
  - FREE: User ID, IB dropdown, screenshot.
  - VIP ($50+): same, plus "above minimum" confirmation.
  - The dropdown shows display names only (+ "Upline: X"). Its last option is the transfer option ("Wala sa list / ibang IB").
  - More than 24 lines → an ephemeral picker (Line ni Ben, Wala sa list, and a paged dropdown). No slash command is required. `/verify-free` and `/verify-vip` with autocomplete remain as a search fallback.
- **#verify → IB ako**
  - New Sub-IB under an upline line: ACCM IB email + upline dropdown (no screenshot).
  - The email is visible to Admins only, via the "Admin: View IB Email" button (logged as `email_viewed`).
  - Approval auto-creates the `Line: {name}` role, the `#review-{slug}` channel and the `ib_lines` row.
- **Review cards**
  - Posted in the referring line's private review channel. They ping that line's reviewers only.
  - Cards show flags: duplicate User ID / email, returning member, upline differs, screenshot missing.
  - Approve / Deny, with deny presets plus a note. The member gets the §10 DM (fallback: `/uu-status`), and the
    decision is logged to D1 and `#admin-log`.
  - The card (with the screenshot) is deleted after the decision.
  - Duplicate User ID: only Admin / Mod may approve or deny. A duplicate IB email cannot be approved by anyone
    (including Admin / Mod); only Admin / Mod may deny it after a manual review. A line IB or Coach without
    Admin / Mod cannot close either kind of duplicate; the card stays pending and no Denied DM is sent.
- **Coach Mike line:** one line, one role, one `#review-coach-mike`, one dropdown entry. Both accounts in
  `COACH_MIKE_DISCORD_USER_IDS` get Coach, can decide Coach Mike cases, and are the escalation root.

## Cron (`*/5 * * * *`, Asia/Manila logic)

Every run is capped at 45 subrequests + D1 queries (`src/meter.ts`) and resumes from a cursor in `cron_runs`.

| Job | Rule |
|---|---|
| 48h escalation | A pending card older than 48h moves to the next upline line's review channel. The screenshot is re-uploaded each hop. It stops at Coach Mike with one `#admin-log` alert. Every posted card is tracked in `review_cards`; if the old-card delete fails after a hop, cron retries it until the screenshot is gone from the lower channel. |
| VIP reminder | 00:00 Manila, 7 days before the 1st. DMs every VIP verified before that moment. |
| VIP reset | On the 1st (only starts on Manila days 1–3): VIP role removed from VIPs verified before the reminder window. FREE and Sub-IB are kept. Idempotent per `YYYY-MM` (`cron_runs` + unique `decision_logs` row). |

## Storage (D1)

`migrations/0003_welcome_posts.sql` adds `welcome_posts` (see the auto-welcome section). `migrations/0001_init.sql` creates six tables: `ib_lines`, `members`, `applications`, `review_cards`, `decision_logs` and `cron_runs`.

- **No balances or amounts are ever stored.** VIP only stores `vip_above_min = yes/no`.
- `accm_ib_email` is shown to admins only.
- Seed: exactly two launch lines, Coach Mike (top) and GFX (upline Coach Mike, `goldfx.society@gmail.com`).

| File | Purpose |
|---|---|
| `sql/0001_verify.sql` | 8 read-only checks, all must return `ok`. One SELECT per check, because D1 caps compound SELECTs. |
| `sql/seed.template.sql` | Reference only. The real seed is `seed.generated.sql`, written by setup (git-ignored). |
| `sql/seed_verify.sql` | 3 checks after seeding. |
| `sql/0001_revert.sql` | Drops all six tables and un-records the migration. **Export a backup first.** |

### D1 run order (Jarvis, after QA PASS + merge)

Use the same Cloudflare account as `gfx-discord-verify-bot`. Set `CI=1` so `migrations apply` doesn't wait on its
confirm prompt.

```bash
cd uu-verify-bot && npm ci
npx wrangler d1 create uu-verify-bot                          # paste database_id into wrangler.toml
CI=1 npx wrangler d1 migrations apply DB --remote
npx wrangler d1 execute DB --remote --file sql/0001_verify.sql   # 8 × ok
npm run setup-server                                           # offline dry-run: review the plan
npm run setup-server -- --dry-run --online                     # optional GET-only diff (token in env)
npm run setup-server -- --apply                                # creates roles/channels; writes setup.out.json + seed.generated.sql
npx wrangler d1 execute DB --remote --file seed.generated.sql
npx wrangler d1 execute DB --remote --file sql/seed_verify.sql   # 3 × ok
# paste the printed [vars] snippet (role/channel ids) into wrangler.toml
npx wrangler secret put DISCORD_PUBLIC_KEY
npx wrangler secret put DISCORD_BOT_TOKEN
npx wrangler deploy
npm run register-commands   # DISCORD_BOT_TOKEN in env; app/guild ids default to wrangler.toml [vars]
# Developer Portal → UU app → Interactions Endpoint URL = https://uu-verify-bot.<subdomain>.workers.dev/interactions
npm run post-verify-panel -- --confirm-ben-ok                   # ONLY with Ben's OK for the public post
```

Revert:

```bash
npx wrangler d1 export uu-verify-bot --remote --output backups/uu-$(date +%F).sql
npx wrangler d1 execute DB --remote --file sql/0001_revert.sql
```

## #community auto-welcome

After a **first-time Free approval** (the member had neither FREE nor VIP) or an **IB approval of a new, non-client Sub-IB**, the bot posts one welcome
in `#community` (`COMMUNITY_CHANNEL_ID`). It pings only that member (`allowed_mentions` = that one user, no embeds). Text: `welcomeMessage()` in `src/copy.ts`.

- Never posts for joins, submissions, denials, `member_left`, role-assign failures, VIP upgrades, Black Mamba approvals, a client becoming a Sub-IB, resets, or bot accounts.
- Runs after the roles, reviewer notice, DM and card cleanup, inside try/catch. A failed post is logged as `[uu-bot] welcome post failed: status N/CODE` (no user id, name or text), is never retried, and never changes the approval.
- Dedupe: `welcome_posts` (migration `0003_welcome_posts.sql`), keyed by Discord user ID, only user id + status + timestamp. The slot is claimed with insert-if-absent before posting. Rows stay when a member leaves.
- No backfill: the migration marks members already verified (members tier free/vip or `is_sub_ib`, plus earlier `approved` decision_logs) as `skipped`.
- Off switches: unset or invalid `COMMUNITY_CHANNEL_ID`, or `WELCOME_ENABLED = "off"`. Manual admin role grants never trigger it (the bot cannot see them).
- Order for whoever merges: apply 0003, run `sql/0003_verify.sql` (4 × ok), then `wrangler deploy` right after. Anyone the old Worker approves in the gap between apply and deploy is not seeded; re-run the migration file once after deploy (`wrangler d1 execute DB --remote --file migrations/0003_welcome_posts.sql`). It is idempotent (`INSERT OR IGNORE`), so it only adds the missed rows and never overwrites. Revert: `sql/0003_revert.sql`.

## Server setup (`scripts/setup-server.ts`)

The default mode is an **offline dry-run** with no token and no network.

- `--dry-run --online`: GET-only diff.
- `--apply`: create and update.
- `--post-panels`: only with `--apply --confirm-ben-ok`.

What setup does:

- **Existing guild defaults:** the `@everyone` role and the managed `UU Bot` role are **kept**. If Discord's
  default `Text Channels` / `Voice Channels` categories, `#general` and the `General` voice channel are still
  present, they are also kept (never deleted, renamed or recreated) and View is denied on them for @everyone
  and Unverified. The bot allow is written first and the @everyone deny last, so the bot never loses View
  mid-run (denying @everyone first caused 403/50001 in a live apply). If those defaults have already been
  deleted, locking them is a no-op: setup does not error and does not recreate them.
- **Roles created:** Unverified, FREE, VIP, Sub-IB, Coach, Admin / Mod, Line: Coach Mike, Line: Ben.
  - A leftover `Line: GFX` is treated as the same gfx-line role (after a saved `setup.out.json` id, then exact `Line: Ben`). Setup reuses it and does not rename it or create a second role. If both names exist, the saved id wins, then `Line: Ben`, and setup warns about the extra role.
  - Coach goes to both Coach Mike accounts. Admin / Mod goes to Ben.
  - If a per-user overwrite (for example Coach Mike on `#review-coach-mike`) returns 404/10009 or 404/10007
    because that account is not in the server yet, setup warns and continues. A later rerun adds the overwrite
    once they have joined. A 404/10003 (unknown channel, e.g. a stale id) is not treated as a missing member.
- **Categories:** START, COMMUNITY, VIP, IB LEADERS, ADMIN, REVIEWS. The full permission matrix is printed by the dry-run.
  Hidden categories (and locked defaults) deny View to @everyone and Unverified, and **allow View + Manage Channels for the bot**
  so the bot can still see them and create child channels (including auto-created `#review-{line}`).
  `pro_indicator` is the VIP voice channel `🔴 pro-indicator-live` (type 2; live id `1573970781744922698` is
  mentioned only as context — setup matches by name or by `setup.out.json` id). A rerun must not recreate a
  text `#pro-indicator`. @everyone / Unverified / FREE deny View; VIP may View, Connect and Read History but
  not Speak, Stream or Send; Coach and Admin / Mod may View, Connect, Speak, Stream, Send and Read History.
  The bot allow includes View, Manage Channels, Connect, Send Messages and the usual bot bits. Manage Messages is
  not required and is not added. Because a voice channel cannot have a topic, setup posts this exact risk line
  once in `🔴 pro-indicator-live`'s text chat (not in the channel name):

  `Education lang, not financial advice. Max 1% risk per trade.`

  Matching is on **bot-authored** messages only. A rerun that already finds a bot message with that
  verbatim text (for example a previous setup post) does not post another, even if a Coach or Admin has
  written below it, including a staff copy of the same line. If the bot message is missing or the previous
  bot text drifted, setup posts a bot copy once, even when a staff message already has the same text. It
  does not delete staff messages, edit existing messages, or try to keep the line first. A drifted earlier
  bot message may remain. Pinning is not attempted: Discord returns 50019 ("This message cannot be pinned
  in this channel") in voice-channel chat, even when the bot has Administrator. The dry-run prints this
  step and labels `🔴 pro-indicator-live` as a voice channel. An online dry-run also reports whether it
  would post or skip after listing messages (GET-only). `#ai-signals` still keeps the same risk line as
  its channel topic.

  The live chat already has message `1573974320437403671` in channel `1573970781744922698` with this
  wording; that line was posted by hand. If it is not authored by the bot, the next apply will post one
  bot copy beside it and will not delete the existing message.
- **Idempotence:** setup matches existing categories/channels by name, or by id from `setup.out.json` if a hidden one is not
  visible in the guild listing. `setup.out.json` is written as each role/channel is created, so a partial apply can be resumed.
  It includes a `warnings` array (empty when none) with plan warnings (for example a leftover `Line: GFX`) and apply-time notes.
  If a sibling category already exists but a hidden one is missing from the listing and has no saved id, setup refuses to
  create it (creating it would duplicate the hidden category).
- **Role order:** after creating roles, setup warns if `UU Bot` sits below any role the bot assigns. It never reorders.
  An admin must drag `UU Bot` above FREE, VIP, Sub-IB, Unverified and all `Line:` roles.
- **Bot permissions:** Ben has granted the UU Bot role Administrator in the live server (no code change
  required). The intended granular set remains Manage Roles, Manage Channels, View Channels, Send Messages,
  Attach Files, Embed Links, Read Message History.

## Secrets and config

- `wrangler.toml` holds only public IDs and `REPLACE_WITH_*` placeholders. `preview_urls` is set to `false`.
  `npm run register-commands` reads `DISCORD_APP_ID` and `GUILD_ID` from `[vars]` (env `DISCORD_APP_ID` /
  `DISCORD_GUILD_ID` or `GUILD_ID` override). The bot token is still env-only.
- `DISCORD_PUBLIC_KEY` and `DISCORD_BOT_TOKEN` are set **only** with `wrangler secret put`. For local dev, use `.dev.vars`
  (git-ignored; see `.dev.vars.example`). Never commit or paste them.

## Develop and test

```bash
npm ci
npm run typecheck
npm test                         # Vitest + real SQLite (better-sqlite3) + mocked Discord
npm run build:dry                # wrangler deploy --dry-run
```

## Assumptions (need Design or Ben confirmation)

1. **VIP carry-over (Design signed off, 22 Nov 2026):** an approved VIP proof in the 7-day window (from 00:00
   Asia/Manila, 7 days before the 1st, until 00:00 on the 1st) keeps VIP through that month's reset, including a
   first-time VIP approval in the window. Those members do not get the reset-day DM. Mid-month approvals outside
   the window still reset.
2. **Reset start window:** the reset only starts on Manila days 1–3, so a mid-month deploy never wipes VIP.
3. **Review channel access:** that line's IB, Coach, Admin and the bot. Uplines see escalated cases in their own channel.
4. **New Sub-IB / upline mismatch (Design signed off, 22 Nov 2026):** a new Sub-IB who wasn't a client gets FREE +
   the upline's line tag. A client who becomes a Sub-IB under a different upline is flagged on the card, not blocked.
5. **Unverified:** an HTTP-only bot can't assign roles on join, so @everyone acts as Unverified. The Unverified role is
   removed on approval if present.
6. **Copy (Design signed off, 22 Nov 2026):** the privacy notice, deny presets beyond §10 (wrong upline, unclear
   FREE/VIP, below $50, duplicate, duplicate email, other), and the VIP reminder. Duplicate deny copy is sent only
   after an Admin / Mod reviews and denies; a line IB or Coach without Admin / Mod cannot approve or deny.
   The in-channel notice is "Duplicate ACCM User ID: Admin / Mod muna ang mag-review bago i-approve o i-Deny."
   (same wording for a non-admin deny of a duplicate IB email). The screenshot-deletion sentence
   was not added to the modal screenshot Label descriptions: Discord caps those at 100 characters (FREE would be
   105, VIP 118). It stays in the privacy notice in `#start-here`, the `#verify` panel, and at the top of both modals.
7. **Leavers and VIP scope:** the bot can't see leaves. Returning members are detected from D1 on their next
   application. The reset only covers VIPs recorded in D1, not VIP roles added by hand.
8. **Inactive IB lines:** an IB line whose owner leaves stays in the dropdown until an admin sets `active = 0` in D1.
