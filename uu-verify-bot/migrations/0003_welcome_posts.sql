-- #community auto-welcome: one row per Discord user ID, so a member is welcomed at most once.
-- Holds ONLY the user id, a status and a timestamp. No name, ACCM id or message text.
-- status: claimed (slot taken, post in flight) | posted | failed (final, never retried) | skipped (verified before launch, no backfill).
-- Idempotent: safe to run twice.

CREATE TABLE IF NOT EXISTS welcome_posts (
  discord_user_id TEXT PRIMARY KEY
                  CHECK (length(discord_user_id) BETWEEN 17 AND 20 AND discord_user_id NOT GLOB '*[^0-9]*'),
  status          TEXT NOT NULL CHECK (status IN ('claimed', 'posted', 'failed', 'skipped')),
  updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- No backfill: everyone already verified through the bot before launch is marked 'skipped'.
-- Source 1: members with a FREE/VIP tier or a Sub-IB line.
INSERT OR IGNORE INTO welcome_posts (discord_user_id, status)
SELECT discord_user_id, 'skipped' FROM members WHERE tier IN ('free', 'vip') OR is_sub_ib = 1;

-- Source 2: earlier approvals in the audit log (Free, VIP, Black Mamba and IB approvals all write action = 'approved').
INSERT OR IGNORE INTO welcome_posts (discord_user_id, status)
SELECT DISTINCT target_discord_id, 'skipped' FROM decision_logs
WHERE action = 'approved' AND target_discord_id IS NOT NULL
  AND length(target_discord_id) BETWEEN 17 AND 20 AND target_discord_id NOT GLOB '*[^0-9]*';
