#!/usr/bin/env bash
# Disposable local PostgreSQL only. Never uses DATABASE_URL or Supabase.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DIR="$(mktemp -d /tmp/wpt-seniority-privacy.XXXXXX)"
PORT=55439
cleanup() { pg_ctl -D "$DIR" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap cleanup EXIT
initdb -D "$DIR" -U wpt_test_admin --auth=trust --no-instructions >/dev/null
pg_ctl -D "$DIR" -o "-h 127.0.0.1 -p $PORT -k $DIR" -l "$DIR/server.log" -w start >/dev/null
SQL=(psql -X -h 127.0.0.1 -p "$PORT" -U wpt_test_admin -d postgres -v ON_ERROR_STOP=1)
"${SQL[@]}" >/dev/null <<'SQL'
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role BYPASSRLS;
CREATE TABLE pilots(id integer, employee_id text, name text);
INSERT INTO pilots VALUES (1, '123456', 'Synthetic Pilot');
CREATE TABLE projections(id integer);
CREATE TABLE bid_data(id integer);
CREATE TABLE ae_awards(id integer);
CREATE VIEW v_latest_pilots WITH(security_invoker=true) AS SELECT * FROM pilots;
CREATE VIEW v_projected_pilot_assignments AS SELECT * FROM pilots;
CREATE VIEW another_nested_view AS SELECT * FROM v_projected_pilot_assignments;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT SELECT ON pilots TO PUBLIC;
GRANT SELECT(employee_id) ON pilots TO anon;
ALTER TABLE pilots ENABLE ROW LEVEL SECURITY;
CREATE POLICY open_read ON pilots FOR SELECT TO anon, authenticated USING(true);
SQL
"${SQL[@]}" -f "$ROOT/supabase/migrations/20261128_seniority_server_only_reads.sql" >/dev/null
"${SQL[@]}" >/dev/null <<'SQL'
DO $$
DECLARE target text;
BEGIN
  FOREACH target IN ARRAY ARRAY['pilots','projections','bid_data','ae_awards',
      'v_latest_pilots','v_projected_pilot_assignments','another_nested_view'] LOOP
    IF has_any_column_privilege('anon', target, 'SELECT') OR
       has_any_column_privilege('authenticated', target, 'SELECT') THEN
      RAISE EXCEPTION 'Public read remains: %', target;
    END IF;
    IF NOT has_table_privilege('service_role', target, 'SELECT') THEN
      RAISE EXCEPTION 'Server lost read access: %', target;
    END IF;
  END LOOP;
  IF (SELECT count(*) FROM pilots) <> 1 THEN RAISE EXCEPTION 'Pilot rows changed'; END IF;
END $$;
SQL
"${SQL[@]}" -f "$ROOT/supabase/rollback/seniority_server_only_reads.sql" >/dev/null
"${SQL[@]}" >/dev/null <<'SQL'
DO $$ BEGIN
  IF NOT has_table_privilege('anon', 'pilots', 'SELECT') THEN
    RAISE EXCEPTION 'Rollback failed to restore prior grants';
  END IF;
END $$;
CREATE FUNCTION public.test_exposed_roster() RETURNS SETOF pilots
LANGUAGE sql SECURITY DEFINER AS $$SELECT * FROM public.pilots$$;
SQL
if "${SQL[@]}" -f "$ROOT/supabase/migrations/20261128_seniority_server_only_reads.sql" >"$DIR/guard.log" 2>&1; then
  echo 'FAIL: publicly executable definer function was not rejected'
  exit 1
fi
grep -q 'Review and restrict publicly executable SECURITY DEFINER function' "$DIR/guard.log"
echo 'PASS: raw/dependent-view/column reads blocked; server reads preserved; rows unchanged; rollback and RPC guard verified.'
