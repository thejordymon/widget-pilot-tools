-- Apply manually in the existing Supabase project's SQL editor.
-- Installation adds a service-role-only function; it does NOT change any rows.
-- The application must be switched to this RPC separately after installation.
BEGIN;

-- Verify the existing schema without reading pilot data or altering tables.
DO $preflight$
DECLARE
    required record;
BEGIN
    FOR required IN
        SELECT mapping.key AS table_name, field.value AS column_name
        FROM pg_catalog.jsonb_each('{
            "pilots": ["employee_id","seniority_number","name","base","fleet","seat","hire_date","retire_date","snapshot_date"],
            "projections": ["employee_id","seniority_number","rank","base","fleet","seat","snapshot_date"],
            "bid_data": ["employee_id","seniority_number","period","base","fleet","seat","is_line_holder","has_vacation","snapshot_date"],
            "ae_awards": ["award_date","award_type","category","base","fleet","seat","employee_id","name","seniority_number","conv_out_of_seq","previous_category","bypass_award","training_month","conversion_date","outside_flying_hours"]
        }'::jsonb) AS mapping
        CROSS JOIN LATERAL pg_catalog.jsonb_array_elements_text(mapping.value) AS field(value)
    LOOP
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns AS c
            WHERE c.table_schema = 'public'
              AND c.table_name = required.table_name
              AND c.column_name = required.column_name
        ) THEN
            RAISE EXCEPTION 'Atomic upload setup stopped: required column public.%.% is missing',
                required.table_name, required.column_name;
        END IF;
    END LOOP;
END;
$preflight$;

CREATE OR REPLACE FUNCTION public.wpt_upload_dataset(dataset text, upload_rows jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
    inserted_count integer;
BEGIN
    IF dataset IS NULL OR dataset NOT IN ('pilots', 'projections', 'bid-data', 'ae-awards') THEN
        RAISE EXCEPTION 'Unsupported upload dataset' USING ERRCODE = '22023';
    END IF;
    IF upload_rows IS NULL OR pg_catalog.jsonb_typeof(upload_rows) <> 'array' THEN
        RAISE EXCEPTION 'Upload rows must be a JSON array' USING ERRCODE = '22023';
    END IF;
    IF pg_catalog.jsonb_array_length(upload_rows) = 0 THEN
        RAISE EXCEPTION 'Upload rows must not be empty' USING ERRCODE = '22023';
    END IF;
    IF EXISTS (
        SELECT 1 FROM pg_catalog.jsonb_array_elements(upload_rows) AS item
        WHERE pg_catalog.jsonb_typeof(item) <> 'object'
           OR NULLIF(pg_catalog.btrim(item->>'employee_id'), '') IS NULL
    ) THEN
        RAISE EXCEPTION 'Every upload row must be an object with an employee ID' USING ERRCODE = '22023';
    END IF;

    -- Serialize writes to each dataset, including overlapping period/date
    -- replacements. A failed or timed-out call rolls back its entire transaction.
    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended('widget-pilot-tools:upload:' || dataset, 0)
    );

    IF dataset = 'pilots' THEN
        INSERT INTO public.pilots (
            employee_id, seniority_number, name, base, fleet, seat,
            hire_date, retire_date, snapshot_date
        )
        SELECT r.employee_id, r.seniority_number, r.name, r.base, r.fleet, r.seat,
               r.hire_date, r.retire_date, r.snapshot_date
        FROM pg_catalog.jsonb_populate_recordset(NULL::public.pilots, upload_rows) AS r;

    ELSIF dataset = 'projections' THEN
        INSERT INTO public.projections (
            employee_id, seniority_number, rank, base, fleet, seat, snapshot_date
        )
        SELECT r.employee_id, r.seniority_number, r.rank, r.base, r.fleet, r.seat,
               r.snapshot_date
        FROM pg_catalog.jsonb_populate_recordset(NULL::public.projections, upload_rows) AS r;

    ELSIF dataset = 'bid-data' THEN
        IF EXISTS (
            SELECT 1 FROM pg_catalog.jsonb_populate_recordset(NULL::public.bid_data, upload_rows) AS r
            WHERE NULLIF(pg_catalog.btrim(r.period), '') IS NULL
        ) THEN
            RAISE EXCEPTION 'Every bid row must have a period' USING ERRCODE = '22023';
        END IF;
        DELETE FROM public.bid_data
        WHERE period IN (
            SELECT r.period
            FROM pg_catalog.jsonb_populate_recordset(NULL::public.bid_data, upload_rows) AS r
        );
        INSERT INTO public.bid_data (
            employee_id, seniority_number, period, base, fleet, seat,
            is_line_holder, has_vacation, snapshot_date
        )
        SELECT r.employee_id, r.seniority_number, r.period, r.base, r.fleet, r.seat,
               r.is_line_holder, r.has_vacation, r.snapshot_date
        FROM pg_catalog.jsonb_populate_recordset(NULL::public.bid_data, upload_rows) AS r;

    ELSIF dataset = 'ae-awards' THEN
        IF EXISTS (
            SELECT 1 FROM pg_catalog.jsonb_populate_recordset(NULL::public.ae_awards, upload_rows) AS r
            WHERE r.award_date IS NULL
        ) THEN
            RAISE EXCEPTION 'Every AE award row must have an award date' USING ERRCODE = '22023';
        END IF;
        DELETE FROM public.ae_awards
        WHERE award_date IN (
            SELECT r.award_date
            FROM pg_catalog.jsonb_populate_recordset(NULL::public.ae_awards, upload_rows) AS r
        );
        INSERT INTO public.ae_awards (
            award_date, award_type, category, base, fleet, seat,
            employee_id, name, seniority_number, conv_out_of_seq,
            previous_category, bypass_award, training_month, conversion_date,
            outside_flying_hours
        )
        SELECT r.award_date, r.award_type, r.category, r.base, r.fleet, r.seat,
               r.employee_id, r.name, r.seniority_number, r.conv_out_of_seq,
               r.previous_category, r.bypass_award, r.training_month, r.conversion_date,
               r.outside_flying_hours
        FROM pg_catalog.jsonb_populate_recordset(NULL::public.ae_awards, upload_rows) AS r;
    END IF;

    GET DIAGNOSTICS inserted_count = ROW_COUNT;
    IF inserted_count <> pg_catalog.jsonb_array_length(upload_rows) THEN
        RAISE EXCEPTION 'Upload did not insert every row; all changes rolled back';
    END IF;
    RETURN inserted_count;
END;
$function$;

-- No elevated privileges, no public/browser execution. The server already uses
-- service_role for these uploads; its existing table permissions still apply.
REVOKE ALL ON FUNCTION public.wpt_upload_dataset(text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wpt_upload_dataset(text, jsonb) TO service_role;
NOTIFY pgrst, 'reload schema';
COMMIT;
