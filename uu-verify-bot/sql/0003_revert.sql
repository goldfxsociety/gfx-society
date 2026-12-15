-- REVERT for migrations/0003_welcome_posts.sql. Drops welcome_posts (rows hold only user id, status, timestamp).
-- Turn the welcome off first (WELCOME_ENABLED = "off") or redeploy the previous Worker: without the table the new code logs
-- "welcome skipped" and posts nothing, verification itself keeps working.
--   npx wrangler d1 execute DB --remote --file sql/0003_revert.sql
-- Afterwards sql/0003_verify.sql reports FAIL, and the migration can be re-applied (the no-backfill seed runs again).
DROP TABLE IF EXISTS welcome_posts;
CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP);
DELETE FROM d1_migrations WHERE name = '0003_welcome_posts.sql';
