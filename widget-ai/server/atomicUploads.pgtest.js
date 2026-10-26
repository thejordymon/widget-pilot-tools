import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";
import test from "node:test";

// A disposable native PostgreSQL cluster, unix socket only. Explicit connection
// flags and a minimal environment prevent using the app's shared/live database.
test("atomic upload migration in isolated PostgreSQL", async (t) => {
    const root = mkdtempSync(path.join(tmpdir(), "wpt-upload-tests-"));
    const data = path.join(root, "data");
    const socket = path.join(root, "socket");
    mkdirSync(socket);
    const env = { PATH: process.env.PATH, HOME: root, LANG: "C", LC_ALL: "C" };
    function run(command, args, input) {
        const result = spawnSync(command, args, { env, input, encoding: "utf8", timeout: 60000 });
        if (result.error) throw result.error;
        return result;
    }
    let started = false;
    t.after(() => {
        if (started) run("pg_ctl", ["-D", data, "-m", "immediate", "-w", "stop"]);
        rmSync(root, { recursive: true, force: true });
    });
    const initialized = run("initdb", ["-D", data, "-A", "trust", "-U", "upload_test", "--no-locale", "--encoding=UTF8"]);
    assert.equal(initialized.status, 0, initialized.stderr);
    const start = run("pg_ctl", ["-D", data, "-l", path.join(root, "postgres.log"), "-o", `-k ${socket} -h '' -p 56432 -F`, "-w", "start"]);
    assert.equal(start.status, 0, start.stderr);
    started = true;

    function sql(text, succeeds = true) {
        const result = run("psql", [
            "--no-psqlrc", "--host", socket, "--port", "56432",
            "--username", "upload_test", "--dbname", "postgres",
            "--set", "ON_ERROR_STOP=1", "--tuples-only", "--no-align", "--quiet",
        ], text);
        if (succeeds) assert.equal(result.status, 0, result.stderr);
        else assert.notEqual(result.status, 0, "SQL was expected to fail.");
        return succeeds ? result.stdout.trim() : result.stderr;
    }
    const literal = (value) => "'" + JSON.stringify(value).replaceAll("'", "''") + "'::jsonb";
    const call = (dataset, rows) => `SELECT public.wpt_upload_dataset('${dataset}', ${literal(rows)});`;

    // Synthetic schemas model the fields used by the existing upload handlers.
    // Row types in the function itself adapt to the real Supabase column types.
    sql(`
        CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
        CREATE TABLE pilots (
            id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            employee_id text NOT NULL, seniority_number integer CHECK (seniority_number > 0),
            name text, base text, fleet text, seat text, hire_date date, retire_date date,
            snapshot_date timestamptz
        );
        CREATE TABLE projections (
            id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            employee_id text NOT NULL, seniority_number integer CHECK (seniority_number > 0),
            rank integer, base text, fleet text, seat text, snapshot_date timestamptz
        );
        CREATE TABLE bid_data (
            id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            employee_id text NOT NULL, seniority_number integer CHECK (seniority_number > 0),
            period text NOT NULL, base text, fleet text, seat text,
            is_line_holder boolean, has_vacation boolean, snapshot_date timestamptz
        );
        CREATE TABLE ae_awards (
            id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            award_date date NOT NULL, award_type text, category text, base text, fleet text, seat text,
            employee_id text NOT NULL, name text, seniority_number integer CHECK (seniority_number > 0),
            conv_out_of_seq boolean, previous_category text, bypass_award boolean,
            training_month text, conversion_date date, outside_flying_hours numeric
        );
        GRANT USAGE ON SCHEMA public TO service_role;
        GRANT SELECT, INSERT, DELETE ON ALL TABLES IN SCHEMA public TO service_role;
        GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;
    `);
    const migration = readFileSync(new URL("../supabase/migrations/20261026_atomic_admin_uploads.sql", import.meta.url), "utf8");
    sql(migration);
    sql(migration); // Installation is repeatable and does not mutate existing data.

    await t.test("only service_role can execute the function, without elevated privileges", () => {
        assert.equal(sql("SELECT has_function_privilege('anon', 'public.wpt_upload_dataset(text,jsonb)', 'EXECUTE');"), "f");
        assert.equal(sql("SELECT has_function_privilege('authenticated', 'public.wpt_upload_dataset(text,jsonb)', 'EXECUTE');"), "f");
        assert.equal(sql("SELECT has_function_privilege('service_role', 'public.wpt_upload_dataset(text,jsonb)', 'EXECUTE');"), "t");
        assert.equal(sql("SELECT prosecdef FROM pg_proc WHERE oid = 'public.wpt_upload_dataset(text,jsonb)'::regprocedure;"), "f");
        assert.match(sql(`SET ROLE anon; ${call("pilots", [{ employee_id: "000001", seniority_number: 1 }])}`, false), /permission denied/);
    });

    await t.test("pilot and projection uploads append completely or roll back completely", () => {
        for (const dataset of ["pilots", "projections"]) {
            const base = { employee_id: "000001", seniority_number: 1, snapshot_date: "2026-10-01T00:00:00Z" };
            assert.equal(sql(`SET ROLE service_role; ${call(dataset, [base])}`), "1");
            const batch = Array.from({ length: 1501 }, (_, index) => ({
                ...base, employee_id: String(index + 2).padStart(6, "0"),
                seniority_number: index === 1500 ? -1 : index + 2,
                snapshot_date: "2026-10-26T00:00:00Z",
            }));
            sql(call(dataset, batch), false);
            assert.equal(sql(`SELECT count(*) FROM ${dataset};`), "1");
            assert.equal(sql(call(dataset, [{ ...base, employee_id: "000002", seniority_number: 2 }])), "1");
            assert.equal(sql(`SELECT count(*) FROM ${dataset};`), "2");
        }
    });

    await t.test("bid replacements preserve old and unrelated periods on failure", () => {
        sql(call("bid-data", [
            { employee_id: "000001", seniority_number: 1, period: "OCT26" },
            { employee_id: "000002", seniority_number: 2, period: "NOV26" },
        ]));
        sql(call("bid-data", [
            { employee_id: "000003", seniority_number: 3, period: "OCT26" },
            { employee_id: "000004", seniority_number: -1, period: "OCT26" },
        ]), false);
        assert.equal(sql("SELECT string_agg(employee_id, ',' ORDER BY employee_id) FROM bid_data;"), "000001,000002");
        sql(call("bid-data", [{ employee_id: "000003", seniority_number: 3, period: "OCT26" }]));
        assert.equal(sql("SELECT string_agg(employee_id, ',' ORDER BY employee_id) FROM bid_data;"), "000002,000003");
    });

    await t.test("AE replacements preserve old and unrelated award dates on failure", () => {
        sql(call("ae-awards", [
            { employee_id: "000001", seniority_number: 1, award_date: "2026-10-01" },
            { employee_id: "000002", seniority_number: 2, award_date: "2026-11-01" },
        ]));
        sql(call("ae-awards", [
            { employee_id: "000003", seniority_number: 3, award_date: "2026-10-01" },
            { employee_id: "000004", seniority_number: -1, award_date: "2026-10-01" },
        ]), false);
        assert.equal(sql("SELECT string_agg(employee_id, ',' ORDER BY employee_id) FROM ae_awards;"), "000001,000002");
        sql(call("ae-awards", [{ employee_id: "000003", seniority_number: 3, award_date: "2026-10-01" }]));
        assert.equal(sql("SELECT string_agg(employee_id, ',' ORDER BY employee_id) FROM ae_awards;"), "000002,000003");
    });

    await t.test("invalid/empty uploads fail without deleting existing data", () => {
        for (const rows of [[], null, {}, [null], [{}]]) sql(call("bid-data", rows), false);
        sql(call("bid-data", [{ employee_id: "000001", period: "" }]), false);
        sql(call("ae-awards", [{ employee_id: "000001", award_date: null }]), false);
        sql(call("unknown", [{ employee_id: "000001" }]), false);
        assert.equal(sql("SELECT count(*) FROM bid_data;"), "2");
        assert.equal(sql("SELECT count(*) FROM ae_awards;"), "2");
    });

    await t.test("installation preserves existing rows and stops on a schema mismatch", () => {
        sql(migration);
        assert.equal(sql("SELECT count(*) FROM pilots;"), "2");
        assert.equal(sql("SELECT count(*) FROM projections;"), "2");
        assert.equal(sql("SELECT count(*) FROM bid_data;"), "2");
        assert.equal(sql("SELECT count(*) FROM ae_awards;"), "2");
        sql("ALTER TABLE public.pilots RENAME COLUMN hire_date TO unavailable_test_column;");
        assert.match(sql(migration, false), /required column public.pilots.hire_date is missing/);
        sql("ALTER TABLE public.pilots RENAME COLUMN unavailable_test_column TO hire_date;");
    });
});
