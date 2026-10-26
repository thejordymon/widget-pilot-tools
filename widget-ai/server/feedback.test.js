import assert from "node:assert/strict";
import test from "node:test";
import { createFeedbackHandler } from "./feedback.js";

const valid = { category: "Bug", message: " Synthetic feedback ", name: " Example ", contact: " example@invalid.test " };
const logger = { error() {} };
async function submit(options = {}, body = valid) {
    const res = {
        statusCode: 200,
        status(code) { this.statusCode = code; return this; },
        json(value) { this.body = value; return this; },
    };
    await createFeedbackHandler({ logger, ...options })({ body, headers: { "user-agent": "synthetic-test" } }, res);
    return res;
}

test("unconfigured feedback delivery does not claim success", async () => {
    const res = await submit();
    assert.equal(res.statusCode, 503);
    assert.equal(res.body.success, undefined);
});
test("a saved message succeeds even if email fails, without exposing provider details", async () => {
    const res = await submit({
        saveFeedback: async () => true,
        sendFeedbackEmail: async () => { throw new Error("private provider details"); },
    });
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, { success: true });
});
test("an accepted email succeeds even if database storage fails", async () => {
    const res = await submit({
        saveFeedback: async () => { throw new Error("private database details"); },
        sendFeedbackEmail: async () => true,
    });
    assert.equal(res.statusCode, 200);
});
test("both delivery failures return a safe retry message, never a false receipt", async () => {
    const fail = async () => { throw new Error("private delivery details"); };
    const res = await submit({ saveFeedback: fail, sendFeedbackEmail: fail });
    assert.equal(res.statusCode, 503);
    assert.doesNotMatch(JSON.stringify(res.body), /private delivery/);
});
test("feedback fields are normalized before delivery and the two channels receive the same record", async () => {
    const records = [];
    const deliver = async (record) => { records.push(record); return true; };
    const res = await submit({ saveFeedback: deliver, sendFeedbackEmail: deliver });
    assert.equal(res.statusCode, 200);
    assert.deepEqual(records[0], {
        category: "Bug", message: "Synthetic feedback", name: "Example",
        contact: "example@invalid.test", user_agent: "synthetic-test",
    });
    assert.deepEqual(records[0], records[1]);
});
test("invalid feedback never reaches storage or email", async () => {
    const deliver = async () => assert.fail("Invalid input must not be delivered.");
    for (const body of [
        null, {}, { ...valid, message: {} }, { ...valid, message: "  " },
        { ...valid, message: "x".repeat(5001) }, { ...valid, category: "Invalid" },
        { ...valid, name: {} }, { ...valid, contact: [] },
    ]) {
        const res = await submit({ saveFeedback: deliver, sendFeedbackEmail: deliver }, body);
        assert.equal(res.statusCode, 400);
    }
});
