-- Emergency rollback ONLY. This restores previous public read exposure.
-- Use only when intentionally reverting the server-only permission cutover.
BEGIN;
DO $$
DECLARE saved record;
BEGIN
    FOR saved IN SELECT restore_sql FROM wpt_security_backup.seniority_read_grants
    LOOP
        EXECUTE saved.restore_sql;
    END LOOP;
END $$;
NOTIFY pgrst, 'reload schema';
COMMIT;
