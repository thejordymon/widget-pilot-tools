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
