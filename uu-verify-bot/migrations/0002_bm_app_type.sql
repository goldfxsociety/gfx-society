-- Allow applications.type = 'bm' (Black Mamba). SQLite cannot ALTER a CHECK, so the table is rebuilt.
-- review_cards references applications(id) ON DELETE CASCADE; foreign_keys are off during the swap so rows are kept.

PRAGMA foreign_keys = OFF;

CREATE TABLE applications_0002 (
  id                       TEXT PRIMARY KEY CHECK (length(id) BETWEEN 17 AND 20 AND id NOT GLOB '*[^0-9]*'),
  applicant_discord_id     TEXT NOT NULL CHECK (length(applicant_discord_id) BETWEEN 17 AND 20 AND applicant_discord_id NOT GLOB '*[^0-9]*'),
  applicant_display_name   TEXT CHECK (applicant_display_name IS NULL OR length(applicant_display_name) <= 100),
  type                     TEXT NOT NULL CHECK (type IN ('free', 'vip', 'ib', 'bm')),
  accm_user_id             TEXT CHECK (accm_user_id IS NULL OR (length(accm_user_id) = 6 AND accm_user_id NOT GLOB '*[^0-9]*')),
  -- PRIVATE, admin-only (IB applications only). Lowercased.
  accm_ib_email            TEXT CHECK (accm_ib_email IS NULL OR (accm_ib_email = lower(accm_ib_email) AND accm_ib_email LIKE '%_@_%._%')),
  -- Client: referring IB line. IB: nominated upline line. NULL only for self-selected transfer route.
  target_ib_line_id        INTEGER REFERENCES ib_lines(id),
  current_reviewer_line_id INTEGER REFERENCES ib_lines(id),
  escalation_hops          INTEGER NOT NULL DEFAULT 0 CHECK (escalation_hops >= 0),
  review_channel_id        TEXT,
  review_message_id        TEXT,
  -- Discord CDN URL of the screenshot on the review card. Cleared when the card is deleted.
  screenshot_url           TEXT,
  screenshot_deleted_at    TEXT,
  status                   TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'denied', 'transferred')),
  decision_reason          TEXT CHECK (decision_reason IS NULL OR length(decision_reason) <= 400),
  decided_by_discord_id    TEXT,
  vip_above_min            TEXT CHECK (vip_above_min IS NULL OR vip_above_min IN ('yes', 'no')),
  -- Comma list: dup_user_id, dup_ib_email, returning, upline_differs, top_alerted, screenshot_missing, member_left.
  flags                    TEXT NOT NULL DEFAULT '',
  created_at               TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  escalate_after_at        TEXT,
  decided_at               TEXT,
  CHECK (type = 'ib' OR accm_user_id IS NOT NULL),
  CHECK (type <> 'ib' OR accm_ib_email IS NOT NULL),
  CHECK (type = 'ib' OR accm_ib_email IS NULL),
  CHECK (type = 'vip' OR vip_above_min IS NULL)
);

INSERT INTO applications_0002 SELECT * FROM applications;
DROP TABLE applications;
ALTER TABLE applications_0002 RENAME TO applications;

CREATE UNIQUE INDEX IF NOT EXISTS applications_one_pending_uq ON applications (applicant_discord_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS applications_escalate_idx ON applications (status, escalate_after_at);
CREATE INDEX IF NOT EXISTS applications_accm_idx ON applications (accm_user_id);
CREATE INDEX IF NOT EXISTS applications_email_idx ON applications (accm_ib_email);
CREATE INDEX IF NOT EXISTS applications_applicant_idx ON applications (applicant_discord_id, created_at);
CREATE INDEX IF NOT EXISTS applications_card_cleanup_idx ON applications (status, screenshot_deleted_at);

PRAGMA foreign_keys = ON;
