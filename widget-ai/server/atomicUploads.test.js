import assert from "node:assert/strict";
import test from "node:test";
import { saveAtomicUpload } from "./atomicUploads.js";

test("all four datasets use exactly one atomic RPC with unchanged payloads", async () => {
    const rows = [{ employee_id: "000001", name: "Synthetic Example" }];
    for (const dataset of ["pilots", "projections", "bid-data", "ae-awards"]) {
        let calls = 0;
        const client = {
            async rpc(name, parameters) {
                calls += 1;
                assert.equal(name, "wpt_upload_dataset");
                assert.deepEqual(parameters, { dataset, upload_rows: rows });
                return { data: 1, error: null };
            },
            from() { assert.fail("No legacy table writes are allowed."); },
        };
        assert.equal(await saveAtomicUpload(client, dataset, rows), 1);
        assert.equal(calls, 1);
    }
});

test("missing migration returns an explicit setup error without legacy writes", async () => {
    for (const code of ["PGRST202", "42883"]) {
        const client = { rpc: async () => ({ error: { code } }) };
        await assert.rejects(
            saveAtomicUpload(client, "pilots", [{ employee_id: "000001" }]),
            (error) => error.status === 503 && /No legacy upload/.test(error.message),
        );
    }
});

test("database failures and unexpected counts never report success", async () => {
    const rows = [{ employee_id: "000001" }];
    await assert.rejects(saveAtomicUpload({
        rpc: async () => ({ error: { message: "test constraint violation" } }),
    }, "pilots", rows), /Atomic upload failed/);
    for (const data of [0, null, "1"]) {
        await assert.rejects(saveAtomicUpload({
            rpc: async () => ({ data, error: null }),
        }, "pilots", rows), /unexpected upload count/);
    }
});

test("invalid inputs do not contact the database", async () => {
    const client = { rpc() { assert.fail("Database must not be contacted."); } };
    for (const [dataset, rows] of [["unknown", [{}]], ["pilots", []], ["pilots", null]]) {
        await assert.rejects(saveAtomicUpload(client, dataset, rows), /supported dataset/);
    }
});
