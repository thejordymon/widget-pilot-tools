import test from "node:test";
import assert from "node:assert/strict";
import { buildPassageIndex, rankPassages, sourceMetadata, terms } from "./pwaRetrieval.js";

const section = (filename, content) => ({ filename, content });

test("PWA and SRH identities remain distinct even when filenames contain the same number", () => {
    assert.equal(sourceMetadata(section("SRH - 09 - Reserve.md")).document, "SRH");
    assert.equal(sourceMetadata(section("9 – Miscellaneous Flying.md")).sectionNumber, "9");
});

test("full-document indexing finds provisions beyond the legacy first 8000 characters", () => {
    const content = "# SECTION 12\n" + "Unrelated opening material.\n".repeat(600) +
        "## Z. Protected rest\nSynthetic protected rest exception applies after duty.";
    const results = rankPassages(buildPassageIndex([section("12 – Hours.md", content)]), ["protected rest exception"]);
    assert.ok(results.some(row => row.content.includes("Synthetic protected rest")));
    assert.ok(results.every(row => row.content.length <= 2800));
});

test("unrelated queries are not accepted merely because a section vector is similar", () => {
    const doc = section("7 - Vacations.md", "# SECTION 7\nVacation allowances and bidding provisions.");
    assert.deepEqual(rankPassages(buildPassageIndex([doc]), ["tomato gardening"], [{ section: doc, score: 0.99 }]), []);
});

test("explicit paragraph references are prioritized and cross-references can expand without keyword overlap", () => {
    const docs = [
        section("23 - Scheduling.md", "# SECTION 23\n## L. Reroute\n### 2. Other clause\nUnrelated provision.\n### 4. Specific clause\nSynthetic reroute pay uses Section 12.A.1."),
        section("12 - Hours.md", "# SECTION 12\n## A. Definitions\n### 1. Qualifying term\nSynthetic definition needed for interpretation."),
    ];
    const results = rankPassages(buildPassageIndex(docs), ["PWA Section 23.L.4"]);
    assert.match(results[0].heading, /L\. Reroute > 4\. Specific/);
    assert.ok(results.some(row => row.sectionNumber === "12" && row.heading.includes("1. Qualifying")));
});

test("retrieval can cover more than three source documents but respects evidence budgets", () => {
    const docs = Array.from({ length: 8 }, (_, n) =>
        section(`${n + 1} - Synthetic.md`, `# SECTION ${n + 1}\nSynthetic protected rest regulations ${"material ".repeat(100)}`));
    const index = buildPassageIndex(docs);
    const results = rankPassages(index, ["protected rest regulations"]);
    assert.ok(new Set(results.map(row => row.filename)).size > 3);
    assert.ok(results.length <= 24);
    const small = rankPassages(index, ["protected rest"], [], { limit: 2, maxChars: 2000 });
    assert.ok(small.length <= 2);
    assert.ok(small.reduce((sum, row) => sum + row.content.length + row.heading.length + row.title.length + 80, 0) <= 2000);
    assert.equal(new Set(results.map(row => row.sourceId)).size, results.length);
});

test("adjacent context stays in the same document and sources remain unmodified", () => {
    const docs = [section("7 - Vacations.md", "# SECTION 7\n## A. Vacation rules\nSynthetic vacation entitlement.\n## B. Exception\nExcept when this other synthetic condition applies.")];
    const original = structuredClone(docs);
    const results = rankPassages(buildPassageIndex(docs), ["vacation entitlement"]);
    assert.ok(results.some(row => row.content.includes("Except when")));
    assert.deepEqual(docs, original);
});

test("pay back and X day spelling variants match the same actual source terms", () => {
    assert.deepEqual(terms("payback X-days"), terms("pay back X days"));
    const docs = [section("23 - Scheduling.md",
        "# SECTION 23\n## S. Reserve\nPay back time applies when duty interrupts an X day under these synthetic conditions.")];
    assert.ok(rankPassages(buildPassageIndex(docs), ["X-day payback time"])
        .some(row => row.content.includes("Pay back time")));
});

test("bare section cross-references select useful rules rather than title-page headings", () => {
    const docs = [
        section("9 - Miscellaneous.md", "# SECTION 9\n## A. Reserve duty\nSynthetic reserve payback uses Section 23."),
        section("23 - Scheduling.md", "# SECTION 23\n## A. Definitions\n### 1. Unrelated rule\nVacation detail.\n## S. Reserve duty\nSynthetic reserve payback qualification and exception."),
    ];
    const results = rankPassages(buildPassageIndex(docs), ["reserve payback"]);
    assert.ok(results.some(row => row.sectionNumber === "23" && row.content.includes("qualification")));
    assert.ok(!results.some(row => row.content.trim() === "# SECTION 23"));
});

test("real spaced PWA references resolve inline subparagraphs despite OCR cross-reference headings", () => {
    const docs = [
        section("12 - Hours.md", "# SECTION 12\n## H. Duty minimum\nSynthetic duty minimum uses Section 4 H. 1. a."),
        section("4 - Guarantees.md", "# SECTION 4\n## H. Removal\n### 1. A pilot acknowledges a removal\n# Section 23 K. 1.\na. Synthetic removal before rotation originates qualifies for the exception.\nb. Other removal."),
    ];
    const results = rankPassages(buildPassageIndex(docs), ["duty minimum"]);
    const removal = results.find(row => row.sectionNumber === "4" && row.content.includes("Synthetic removal"));
    assert.ok(removal);
    assert.match(removal.heading, /H\. Removal > 1\. A pilot/);
});
