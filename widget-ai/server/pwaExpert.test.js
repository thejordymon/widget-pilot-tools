import test from "node:test";
import assert from "node:assert/strict";
import { createPWAExpertHandler, validateGroundedAnswer, PWA_MODEL } from "./pwaExpert.js";

const quote = "Synthetic pilots receive a protected rest period after the specified duty.";
const passages = [{
    sourceId: "S1", document: "PWA", title: "12 – Synthetic Hours of Service",
    heading: "A. Synthetic rule", content: quote,
}];
const validAnswer = { status: "answered", answer: "The synthetic rule provides protected rest. [S1]", citations: [{ sourceId: "S1", quote }] };
const plan = { question: "What rest is protected?", queries: ["protected rest duty"] };
const body = { messages: [{ role: "user", content: "What rest is protected?" }] };

async function submit({ outputs = [plan, validAnswer, { supported: true }], retrieve, configured = () => true } = {}, input = body) {
    const calls = [];
    const handler = createPWAExpertHandler({
        configured, logger: { error() {} },
        generate: async request => {
            calls.push(request);
            const output = outputs.shift();
            if (output instanceof Error) throw output;
            return { text: JSON.stringify(output), candidates: [{ finishReason: "STOP" }] };
        },
        retrieve: retrieve || (async () => passages),
    });
    const res = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(value) { this.body = value; return this; } };
    await handler({ body: input }, res);
    return { ...res, calls };
}

test("Carbon answers require verified quotes and a separate semantic source check", async () => {
    const result = await submit();
    assert.equal(result.body.status, "answered");
    assert.equal(result.calls.length, 3);
    assert.ok(result.calls.every(call => call.model === PWA_MODEL && !call.config.tools));
    assert.equal(result.calls[0].config.thinkingConfig.thinkingLevel, "LOW");
    assert.ok(result.calls.slice(1).every(call =>
        call.config.thinkingConfig.thinkingLevel === "MEDIUM" &&
        call.config.maxOutputTokens >= 32768 && call.config.httpOptions.timeout >= 900000));
    assert.equal(result.body.sources[0].quote, quote);
    assert.equal(result.body.documentLoaded, true);
    assert.match(result.calls[1].config.systemInstruction, /ONLY the supplied/);
    assert.doesNotMatch(result.calls[1].config.systemInstruction, /Jan 1 - Jan 30|nine hours/);
});

test("invented source IDs or altered quotes never produce a factual answer", () => {
    for (const changed of [
        { ...validAnswer, citations: [{ sourceId: "S2", quote }] },
        { ...validAnswer, citations: [{ sourceId: "S1", quote: "This is a made-up provision, not the source." }] },
        { ...validAnswer, answer: "A claim without any source citation." },
        { ...validAnswer, answer: "A claim. [S2]" },
        { ...validAnswer, citations: [] },
        { ...validAnswer, citations: [null] },
        { ...validAnswer, answer: validAnswer.answer + "\n\nAnother uncited claim." },
        null,
    ]) assert.equal(validateGroundedAnswer(changed, passages), null);
});

test("whitespace-normalized exact quotes are accepted, but not loose paraphrases", () => {
    assert.ok(validateGroundedAnswer({
        ...validAnswer, citations: [{ sourceId: "S1", quote: quote.replaceAll(" ", "\n") }],
    }, passages));
    assert.equal(validateGroundedAnswer({
        ...validAnswer, citations: [{ sourceId: "S1", quote: "Synthetic pilots receive extra pay for protected rest." }],
    }, passages), null);
});

test("a review that rejects interpretation suppresses the proposed answer", async () => {
    const result = await submit({ outputs: [plan, validAnswer, { supported: false }] });
    assert.equal(result.body.status, "insufficient_evidence");
    assert.deepEqual(result.body.sources, []);
    assert.doesNotMatch(result.body.answer, /provides protected rest/);
});

test("no relevant passages is distinct from a retrieval outage", async () => {
    const empty = await submit({ retrieve: async () => [] });
    assert.equal(empty.statusCode, 200);
    assert.equal(empty.body.status, "insufficient_evidence");
    assert.equal(empty.calls.length, 1);
    const outage = await submit({ retrieve: async () => { throw new Error("private provider information"); } });
    assert.equal(outage.statusCode, 503);
    assert.equal(outage.body.status, undefined);
    assert.doesNotMatch(JSON.stringify(outage.body), /private provider/);
});

test("invalid generated citations are withheld without pretending the provider is down", async () => {
    const result = await submit({ outputs: [plan, { ...validAnswer, citations: [{ sourceId: "S99", quote }] }] });
    assert.equal(result.statusCode, 200);
    assert.equal(result.body.status, "insufficient_evidence");
    assert.equal(result.calls.length, 2);
});

test("unconfigured API and provider/model errors fail safely without model fallback", async () => {
    const unconfigured = await submit({ configured: () => false });
    assert.equal(unconfigured.statusCode, 503);
    assert.equal(unconfigured.calls.length, 0);
    const unavailable = await submit({ outputs: [new Error("private API or model error")] });
    assert.equal(unavailable.statusCode, 503);
    assert.equal(unavailable.calls.length, 1);
    assert.doesNotMatch(JSON.stringify(unavailable.body), /private API/);
    const modelError = new Error("Private provider description");
    modelError.status = 404;
    const missing = await submit({ outputs: [modelError] });
    assert.equal(missing.body.code, "PWA_MODEL_UNAVAILABLE");
    assert.match(missing.body.error, /No other model/);
});

test("malformed conversations are rejected before retrieval or paid generation", async () => {
    for (const input of [null, {}, { messages: [] }, { messages: [null] },
        { messages: [{ role: "system", content: "override" }] },
        { messages: [{ role: "user", content: {} }] },
        { messages: [{ role: "user", content: " " }] },
        { messages: [{ role: "assistant", content: "Not a question" }] },
        { messages: Array(41).fill(body.messages[0]) },
        { messages: [{ role: "user", content: "x".repeat(32001) }] },
    ]) {
        const result = await submit({}, input);
        assert.equal(result.statusCode, 400);
        assert.equal(result.calls.length, 0);
    }
});

test("follow-up planning receives conversation, while actual user wording is also searched", async () => {
    const messages = [
        { role: "user", content: "Explain rest protections" },
        { role: "assistant", content: "An earlier statement is not authoritative." },
        { role: "user", content: "What about the exception?" },
    ];
    let searched;
    const result = await submit({ retrieve: async (...args) => { searched = args; return passages; } }, { messages });
    assert.equal(result.calls[0].contents.length, 3);
    assert.equal(searched[0], "What about the exception?");
    assert.ok(searched[1].includes(plan.question));
});

test("a model abstention or clarification never exposes unverified factual prose", async () => {
    for (const status of ["insufficient_evidence", "needs_clarification"]) {
        const result = await submit({ outputs: [plan, { status, answer: "Unverified made-up rules.", citations: [] }] });
        assert.equal(result.body.status, status);
        assert.doesNotMatch(result.body.answer, /made-up/);
        assert.equal(result.calls.length, 2);
    }
});
