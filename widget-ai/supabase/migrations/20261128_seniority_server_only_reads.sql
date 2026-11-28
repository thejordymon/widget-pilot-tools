-- COORDINATED CUTOVER ONLY: publish and verify the server-backed analyzer FIRST.
-- This affects the shared preview/live Supabase project. Older browser clients
-- will stop reading data and must reload. No pilot rows are changed or deleted.
-- Run in the EXISTING Supabase SQL editor as the database administrator.
BEGIN;

CREATE SCHEMA IF NOT EXISTS wpt_security_backup;
REVOKE ALL ON SCHEMA wpt_security_backup FROM PUBLIC, anon, authenticated;
CREATE TABLE IF NOT EXISTS wpt_security_backup.seniority_read_grants (
    restore_sql text PRIMARY KEY
);
REVOKE ALL ON ALL TABLES IN SCHEMA wpt_security_backup FROM PUBLIC, anon, authenticated;

-- Include every public view that depends on these raw tables, transitively.
CREATE TEMP TABLE wpt_protected_relations ON COMMIT DROP AS
WITH RECURSIVE protected(oid) AS (
    SELECT c.oid FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname IN
        ('pilots', 'projections', 'bid_data', 'ae_awards',
         'v_latest_pilots', 'v_projected_pilot_assignments')
    UNION
    SELECT r.ev_class
    FROM protected p
    JOIN pg_depend d ON d.refobjid = p.oid
    JOIN pg_rewrite r ON r.oid = d.objid AND d.classid = 'pg_rewrite'::regclass
)
SELECT DISTINCT c.oid, n.nspname, c.relname
FROM protected p JOIN pg_class c ON c.oid = p.oid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p', 'v', 'm', 'f');

-- Save exact existing read grants before revocation, for an emergency rollback.
INSERT INTO wpt_security_backup.seniority_read_grants(restore_sql)
SELECT format('GRANT SELECT ON TABLE %I.%I TO %s%s;',
    g.table_schema, g.table_name,
    CASE WHEN g.grantee = 'PUBLIC' THEN 'PUBLIC' ELSE quote_ident(g.grantee) END,
    CASE WHEN g.is_grantable = 'YES' THEN ' WITH GRANT OPTION' ELSE '' END)
FROM information_schema.table_privileges g
JOIN wpt_protected_relations r ON r.nspname = g.table_schema AND r.relname = g.table_name
WHERE g.privilege_type = 'SELECT' AND g.grantee IN ('PUBLIC', 'anon', 'authenticated')
ON CONFLICT DO NOTHING;

INSERT INTO wpt_security_backup.seniority_read_grants(restore_sql)
SELECT format('GRANT SELECT (%I) ON TABLE %I.%I TO %s%s;',
    g.column_name, g.table_schema, g.table_name,
    CASE WHEN g.grantee = 'PUBLIC' THEN 'PUBLIC' ELSE quote_ident(g.grantee) END,
    CASE WHEN g.is_grantable = 'YES' THEN ' WITH GRANT OPTION' ELSE '' END)
FROM information_schema.column_privileges g
JOIN wpt_protected_relations r ON r.nspname = g.table_schema AND r.relname = g.table_name
WHERE g.privilege_type = 'SELECT' AND g.grantee IN ('PUBLIC', 'anon', 'authenticated')
ON CONFLICT DO NOTHING;

DO $$
DECLARE relation record; columns_sql text; function_record record;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM wpt_protected_relations WHERE relname = 'pilots') THEN
        RAISE EXCEPTION 'Expected pilots table is missing; verify the Supabase project.';
    END IF;
    -- A publicly executable definer RPC could bypass relation restrictions.
    -- Stop rather than silently declare protection if an obvious one is found.
    FOR function_record IN
        SELECT p.oid, p.proname
        FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.prokind = 'f' AND p.prosecdef
          AND (has_function_privilege('anon', p.oid, 'EXECUTE')
            OR has_function_privilege('authenticated', p.oid, 'EXECUTE'))
          AND pg_get_functiondef(p.oid) ~*
              '\m(pilots|projections|bid_data|ae_awards|v_latest_pilots|v_projected_pilot_assignments)\M'
    LOOP
        RAISE EXCEPTION 'Review and restrict publicly executable SECURITY DEFINER function % before cutover.',
            function_record.proname;
    END LOOP;
    FOR relation IN SELECT * FROM wpt_protected_relations LOOP
        EXECUTE format('GRANT SELECT ON TABLE %I.%I TO service_role',
            relation.nspname, relation.relname);
        EXECUTE format('REVOKE SELECT ON TABLE %I.%I FROM PUBLIC, anon, authenticated',
            relation.nspname, relation.relname);
        SELECT string_agg(quote_ident(a.attname), ', ' ORDER BY a.attnum)
        INTO columns_sql FROM pg_attribute a
        WHERE a.attrelid = relation.oid AND a.attnum > 0 AND NOT a.attisdropped;
        IF columns_sql IS NOT NULL THEN
            EXECUTE format('REVOKE SELECT (%s) ON TABLE %I.%I FROM PUBLIC, anon, authenticated',
                columns_sql, relation.nspname, relation.relname);
        END IF;
        IF has_any_column_privilege('anon', relation.oid, 'SELECT')
            OR has_any_column_privilege('authenticated', relation.oid, 'SELECT') THEN
            RAISE EXCEPTION 'Read access remains through another role on %.%; review role inheritance.',
                relation.nspname, relation.relname;
        END IF;
    END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
COMMIT;
