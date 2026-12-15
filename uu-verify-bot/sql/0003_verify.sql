-- Read-only check for migrations/0003_welcome_posts.sql. Every row must say result = 'ok'. One SELECT per check (D1 caps compound SELECTs).
SELECT 'welcome_posts_table' AS check_name,
       CASE WHEN (SELECT count(*) FROM sqlite_master WHERE type = 'table' AND name = 'welcome_posts') = 1
            THEN 'ok' ELSE 'FAIL' END AS result;

SELECT 'welcome_posts_columns_id_status_time_only' AS check_name,
       CASE WHEN (SELECT group_concat(name) FROM (SELECT name FROM pragma_table_info('welcome_posts') ORDER BY cid)) = 'discord_user_id,status,updated_at'
            THEN 'ok' ELSE 'FAIL' END AS result;

SELECT 'welcome_posts_status_check' AS check_name,
       CASE WHEN (SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'welcome_posts') LIKE '%''claimed'', ''posted'', ''failed'', ''skipped''%'
            THEN 'ok' ELSE 'FAIL' END AS result;

-- Every member / approval that existed at migration time is covered. After the migration and before the first post, no row may be missing.
SELECT 'no_verified_member_without_a_row' AS check_name,
       CASE WHEN (SELECT count(*) FROM members m WHERE (m.tier IN ('free', 'vip') OR m.is_sub_ib = 1)
                  AND NOT EXISTS (SELECT 1 FROM welcome_posts w WHERE w.discord_user_id = m.discord_user_id)) = 0
            THEN 'ok' ELSE 'FAIL' END AS result;
