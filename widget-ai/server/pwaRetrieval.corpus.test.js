import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { buildPassageIndex, rankPassages } from "./pwaRetrieval.js";

// Real local documents only; no database writes, API calls or paid evaluations.
const dir = new URL("../pwa_sections/processed_markdown/", import.meta.url);
const sections = fs.readdirSync(dir).filter(filename => filename.endsWith(".md"))
    .map(filename => ({ filename, content: fs.readFileSync(new URL(filename, dir), "utf8") }));
const index = buildPassageIndex(sections);

test("installed documents supply DPM and its referenced suit-up exception for follow-ups", () => {
    const passages = rankPassages(index, [
        "What is duty period minimum (DPM), and which PWA provision states it?",
        "Does that also apply if I acknowledge removal before the rotation originates?",
    ]);
    assert.ok(passages.some(p => p.sectionNumber === "12" && /H\. Duty Period Minimum/.test(p.heading)));
    assert.ok(passages.some(p => p.sectionNumber === "4" && /H\. Suit-Up/.test(p.heading) &&
        /has not acknowledged/.test(p.content)));
});

test("installed documents supply the actual PWA GS and GSWC definitions", () => {
    const passages = rankPassages(index, ["How is a Green Slip (GS) different from a Green Slip with Conflict (GSWC)?"]);
    assert.ok(passages.some(p => p.sectionNumber === "23" && /16\. “Green slip”/.test(p.content)));
    assert.ok(passages.some(p => p.sectionNumber === "23" && /17\. “Green slip with conflict”/.test(p.content)));
});

test("Quick Slip award windows retrieve MOU rules and conditional implementation", () => {
    const passages = rankPassages(index, ["Does a Quick Slip QS have an offer window and how long is the award window?"]);
    assert.ok(passages.some(p => p.document === "MOU" && /single, 12-minute\s+award window and no offer window/.test(p.content)));
    assert.ok(passages.some(p => p.document === "MOU" &&
        /Paragraphs 1\. and 2\. of this MOU will become effective/.test(p.content)));
    assert.ok(passages.filter(p => p.document === "MOU").every(p => /25-05/.test(p.title)));
});

test("Quick Slip reserve pay retrieves the complete long-call premium clause", () => {
    const passages = rankPassages(index, ["What pay does a long call reserve pilot receive for a QS report within 18 hours of first attempted contact?"]);
    assert.ok(passages.some(p => p.document === "MOU" &&
        /single pay, no credit for the\s+first duty period/.test(p.content)));
});

test("MOU sick verification and coverage-ladder amendments remain searchable", () => {
    for (const [question, rule] of [
        ["What does MOU 25-05 say about temporary suspension of sick leave verification and the completion date?",
            /No pilot will be required to verify their sick leave/],
        ["Can the Company skip the quick slip step of coverage under Section 23 M. 7. and must both pilots receive pay?",
            /both pilots receive pay and credit/],
    ]) {
        assert.ok(rankPassages(index, [question]).some(p => p.document === "MOU" && rule.test(p.content)));
    }
});
