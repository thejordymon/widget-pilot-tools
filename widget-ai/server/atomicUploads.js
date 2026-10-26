const datasets = new Set(["pilots", "projections", "bid-data", "ae-awards"]);

// Prepared for activation AFTER the Supabase migration is installed.
// There is intentionally no fallback to nontransactional deletes/batch inserts.
export async function saveAtomicUpload(supabase, dataset, rows) {
    if (!datasets.has(dataset) || !Array.isArray(rows) || rows.length === 0) {
        throw new Error("A supported dataset and non-empty row array are required.");
    }
    const { data, error } = await supabase.rpc("wpt_upload_dataset", {
        dataset,
        upload_rows: rows,
    });
    if (error) {
        if (error.code === "PGRST202" || error.code === "42883") {
            const missingMigration = new Error(
                "Atomic uploads are not configured in Supabase. Apply the atomic-admin-uploads migration before uploading. No legacy upload was attempted.",
            );
            missingMigration.status = 503;
            throw missingMigration;
        }
        throw new Error(`Atomic upload failed: ${error.message}`);
    }
    if (!Number.isInteger(data) || data !== rows.length) {
        throw new Error("The database returned an unexpected upload count. Verify the upload status before retrying.");
    }
    return data;
}
