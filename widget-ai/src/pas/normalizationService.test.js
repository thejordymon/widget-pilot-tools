import assert from "node:assert/strict";
import test from "node:test";
import { normalizeStatement } from "./normalizationService.js";

test("PAS normalization remains local and returns its existing result shape", async () => {
    const previousFetch = globalThis.fetch;
    globalThis.fetch = () => assert.fail("PAS parsing must not send statement text over the network.");
    try {
        const result = await normalizeStatement("2026 OCT\n");
        assert.equal(result.summary.period, "2026 OCT");
        assert.equal(result.summary.totalAmount, 0);
        assert.deepEqual(result.payDetails, []);
        assert.deepEqual(result.flights, []);
    } finally {
        globalThis.fetch = previousFetch;
    }
});
