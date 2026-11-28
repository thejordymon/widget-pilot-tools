// Reproducible text-layer import. No AI rewriting of contractual source text.
// Usage: node scripts/importQuickSlipMou.mjs ../attached_assets/Quick_Slip_MOU_1795840485960.pdf
import fs from "node:fs";
import { execFileSync } from "node:child_process";

const input = process.argv[2];
if (!input || !fs.existsSync(input)) throw new Error("Provide the original MOU PDF path");
const extracted = execFileSync("pdftotext", ["-layout", input, "-"], { encoding: "utf8" });
const pages = extracted.split("\f").filter(page => page.trim());
if (pages.length !== 12 || !extracted.includes("25-05")) {
    throw new Error("Expected the 12-page MOU 25-05; inspect a different revision before importing");
}
const text = [
    "# MOU #25-05 — New Quick Slip Step of Coverage & Section 23 M. 7. Improvements",
    "",
    "Source: supplied 12-page MOU PDF. Page numbers below refer to that PDF.",
    "This supplement is kept separate from the base PWA. See PDF page 11 for the effective-date conditions and signing date.",
    "",
    ...pages.flatMap((page, index) => {
        const lines = page.split("\n")
            .filter(line => !/^\s*MOU #25-05\s*[–-]/.test(line))
            .map(line => line.replace(/^\s{0,4}\d{1,2}(?: {2,}|$)/, "").trimEnd())
            .map(line => line.trimStart());
        // Make added/amended provision instructions searchable headings while
        // leaving their wording and all following clauses unmodified.
        return [`## PDF page ${index + 1}`, "", ...lines.map(line =>
            /^(?:Add|Amend) (?:\(new\) )?Section .+to read:$/.test(line) ? `### ${line}` : line), ""];
    }),
].join("\n").replace(/\n{3,}/g, "\n\n");
fs.writeFileSync(new URL("../pwa_sections/processed_markdown/MOU - 25-05 - Quick Slip.md", import.meta.url), text + "\n");
console.log(`Imported all ${pages.length} pages of MOU 25-05 without rewriting source provisions.`);
