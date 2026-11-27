import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { createPWAExpertHandler, validateGroundedAnswer, PWA_MODEL } from "./pwaExpert.js";

const quote = "Synthetic pilots receive a protected rest period after the specified duty.";
const passages = [{
    sourceId: "S1", document: "PWA", title: "12 – Synthetic Hours of Service",
    heading: "A. Synthetic rule", content: quote,
}];
const validAnswer = { status: "answered", answer: "The synthetic rule provides protected rest. [S1]", citations: [{ sourceId: "S1", quote }] };
const body = { messages: [{ role: "user", content: "What rest is protected?" }] };

async function submit({ outputs = [validAnswer], retrieve, configured = () => true } = {}, input = body) {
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

test("Flash answers use a single bounded generation with verified source quotes", async () => {
    const result = await submit();
    assert.equal(result.body.status, "answered");
    assert.equal(result.calls.length, 1);
    assert.equal(PWA_MODEL, "gemini-3.8-flash");
    assert.ok(result.calls.every(call => call.model === PWA_MODEL && !call.config.tools));
    assert.equal(result.calls[0].config.thinkingConfig.thinkingLevel, "LOW");
    assert.equal(result.calls[0].config.maxOutputTokens, 8192);
    assert.equal(result.calls[0].config.httpOptions.timeout, 45000);
    assert.ok(result.calls[0].config.abortSignal instanceof AbortSignal);
    assert.equal(result.body.sources[0].quote, quote);
    assert.equal(result.body.documentLoaded, true);
    assert.match(result.calls[0].config.systemInstruction, /ONLY the supplied/);
    assert.doesNotMatch(result.calls[0].config.systemInstruction, /Jan 1 - Jan 30|nine hours/);
});

test("invented source IDs never produce a factual answer", () => {
    for (const changed of [
        { ...validAnswer, answer: "A claim without any source citation." },
        { ...validAnswer, answer: "A claim. [S2]" },
        null,
    ]) assert.equal(validateGroundedAnswer(changed, passages), null);
});

test("only exact source text is displayed as a quote; paraphrases do not hide source-backed answers", () => {
    assert.ok(validateGroundedAnswer({
        ...validAnswer, citations: [{ sourceId: "S1", quote: quote.replaceAll(" ", "\n") }],
    }, passages));
    const paraphrased = validateGroundedAnswer({
        ...validAnswer, citations: [{ sourceId: "S1", quote: "Synthetic pilots receive extra pay for protected rest." }],
    }, passages);
    assert.equal(paraphrased.sources[0].quote, "");
    assert.equal(paraphrased.sources[0].context, quote);
    const optional = validateGroundedAnswer({ ...validAnswer, citations: [{ sourceId: "S1" }] }, passages);
    assert.equal(optional.status, "answered");
    assert.equal(optional.sources[0].quote, "");
});

test("uncited headings and follow-up questions do not discard a properly sourced answer", async () => {
    const result = await submit({ outputs: [{
        ...validAnswer, answer: "### Summary\n\n" + validAnswer.answer + "\n\nWould you clarify your situation?",
    }] });
    assert.equal(result.body.status, "answered");
    assert.equal(result.calls.length, 1);
});

test("no relevant passages is distinct from a retrieval outage", async () => {
    const empty = await submit({ retrieve: async () => [] });
    assert.equal(empty.statusCode, 200);
    assert.equal(empty.body.status, "insufficient_evidence");
    assert.equal(empty.calls.length, 0);
    const outage = await submit({ retrieve: async () => { throw new Error("private provider information"); } });
    assert.equal(outage.statusCode, 503);
    assert.equal(outage.body.status, undefined);
    assert.doesNotMatch(JSON.stringify(outage.body), /private provider/);
});

test("invalid generated citations are withheld without pretending the provider is down", async () => {
    const result = await submit({ outputs: [{ ...validAnswer, answer: "Unsupported reference. [S99]" }] });
    assert.equal(result.statusCode, 200);
    assert.equal(result.body.status, "insufficient_evidence");
    assert.equal(result.calls.length, 1);
});

test("grouped references and optional quote annotation formatting resolve to real supplied sources", () => {
    const extra = { ...passages[0], sourceId: "S2" };
    const result = validateGroundedAnswer({
        ...validAnswer, answer: "Both passages describe this rule. [S1, S2]",
        citations: [{ sourceId: "[s1]", quote }, { sourceId: "S3", quote: "Unused annotation" }],
    }, [...passages, extra]);
    assert.equal(result.answer, "Both passages describe this rule. [S1][S2]");
    assert.deepEqual(result.sources.map(source => source.id), ["S1", "S2"]);
    assert.equal(result.sources[0].quote, quote);
    assert.equal(validateGroundedAnswer({
        ...validAnswer, answer: "Unknown grouped source. [S1, S99]",
    }, passages), null);
    assert.equal(validateGroundedAnswer({ ...validAnswer, citations: [] }, passages).status, "answered");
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

test("follow-up retrieval uses recent user questions without another AI planning call", async () => {
    const messages = [
        { role: "user", content: "Explain rest protections" },
        { role: "assistant", content: "An earlier statement is not authoritative." },
        { role: "user", content: "What about the exception?" },
    ];
    let searched;
    const result = await submit({ retrieve: async (...args) => { searched = args; return passages; } }, { messages });
    const request = JSON.parse(result.calls[0].contents[0].parts[0].text);
    assert.equal(request.conversation.length, 3);
    assert.equal(searched[0], "What about the exception?");
    assert.deepEqual(searched[1], ["Explain rest protections", "What about the exception?"]);
    assert.ok(!searched[1].some(query => query.includes("earlier statement")));
});

test("a model abstention or clarification never exposes unverified factual prose", async () => {
    for (const status of ["insufficient_evidence", "needs_clarification"]) {
        const result = await submit({ outputs: [{ status, answer: "Unverified made-up rules.", citations: [] }] });
        assert.equal(result.body.status, status);
        assert.doesNotMatch(result.body.answer, /made-up/);
        assert.equal(result.calls.length, 1);
    }
});

test("clarification asks specific questions rather than returning only a generic dead end", async () => {
    const result = await submit({ outputs: [{
        status: "needs_clarification", answer: "Not a verified factual answer.", citations: [],
        clarificationQuestions: ["Was the trip assigned or voluntarily picked up?", "Which dates are involved?"],
    }] });
    assert.match(result.body.answer, /Was the trip assigned/);
    assert.doesNotMatch(result.body.answer, /Not a verified/);
});

test("a provider timeout returns a specific retryable error without leaking content", async () => {
    const timeout = Object.assign(new Error("private provider content"), { status: 504 });
    const result = await submit({ outputs: [timeout] });
    assert.equal(result.statusCode, 504);
    assert.equal(result.body.code, "PWA_TIMEOUT");
    assert.doesNotMatch(JSON.stringify(result.body), /private provider/);
});

test("disconnects stop waiting and do not start another paid call", async () => {
    for (const stage of ["retrieval", "answer"]) {
        const res = new EventEmitter();
        res.destroyed = false;
        res.status = res.json = () => assert.fail("Disconnected response must not be written");
        let calls = 0;
        const disconnect = () => queueMicrotask(() => {
            res.destroyed = true;
            res.emit("close");
        });
        const never = () => new Promise(() => {});
        const handler = createPWAExpertHandler({
            configured: () => true, logger: { error() {} },
            retrieve: async () => {
                if (stage === "retrieval") { disconnect(); return never(); }
                return passages;
            },
            generate: async () => { calls++; disconnect(); return never(); },
        });
        await handler({ body }, res);
        assert.equal(calls, stage === "retrieval" ? 0 : 1);
        assert.equal(res.listenerCount("close"), 0);
    }
});
