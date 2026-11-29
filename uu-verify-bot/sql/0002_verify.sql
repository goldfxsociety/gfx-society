-- Read-only check for migrations/0002_bm_app_type.sql. Every row must say result = 'ok'.
SELECT 'applications_type_allows_bm' AS check_name,
       CASE WHEN (SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'applications') LIKE '%''bm''%'
            THEN 'ok' ELSE 'FAIL' END AS result;

SELECT 'applications_indexes_restored' AS check_name,
       CASE WHEN (SELECT count(*) FROM sqlite_master WHERE type = 'index' AND name IN (
                  'applications_one_pending_uq', 'applications_escalate_idx', 'applications_accm_idx',
                  'applications_email_idx', 'applications_applicant_idx', 'applications_card_cleanup_idx')) = 6
            THEN 'ok' ELSE 'FAIL' END AS result;
