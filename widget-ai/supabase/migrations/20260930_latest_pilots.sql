-- Apply in the existing Supabase project's SQL editor. The application uses
-- this view instead of transferring every retained snapshot to the browser.
CREATE OR REPLACE FUNCTION public.normalize_pilot_employee_id(raw_id text)
RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE
AS $$
  SELECT CASE
    WHEN raw_id IS NULL OR btrim(raw_id) = '' THEN ''
    WHEN btrim(raw_id) ~ '^0[0-9]{6}$' THEN substr(btrim(raw_id), 2)
    WHEN length(btrim(raw_id)) < 6 THEN lpad(btrim(raw_id), 6, '0')
    ELSE btrim(raw_id)
  END
$$;

-- Match the view's DISTINCT ON ordering so old snapshots can stay in place.
CREATE INDEX IF NOT EXISTS pilots_latest_normalized_id_idx
ON public.pilots (
  public.normalize_pilot_employee_id(employee_id),
  snapshot_date DESC NULLS LAST,
  employee_id,
  id
);

-- Find the most recent row for each normalized ID across *all* uploads.
-- Choosing IDs first avoids fetching full historical rows during the scan.
-- The existing browser ordering chose the alphabetically first raw ID and
-- lowest row ID when dates tied; retain that deterministic tie-break.
-- A regular view is evaluated on every read: CURRENT_DATE excludes pilots
-- whose latest row says they retired before today, without a scheduled refresh.
-- Filter AFTER choosing the latest row so an older row cannot revive a retiree.
CREATE OR REPLACE VIEW public.v_latest_pilots
WITH (security_invoker = true)
AS
SELECT p.*
FROM (
  SELECT DISTINCT ON (public.normalize_pilot_employee_id(employee_id)) id
  FROM public.pilots
  WHERE public.normalize_pilot_employee_id(employee_id) <> ''
  ORDER BY public.normalize_pilot_employee_id(employee_id),
           snapshot_date DESC NULLS LAST, employee_id, id
) latest
JOIN public.pilots p ON p.id = latest.id
WHERE p.retire_date IS NULL OR p.retire_date::date >= CURRENT_DATE;

GRANT SELECT ON public.v_latest_pilots TO anon, authenticated;