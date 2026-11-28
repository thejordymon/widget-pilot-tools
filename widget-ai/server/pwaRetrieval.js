import crypto from "node:crypto";

const STOP = new Set(("a an and are as at be been but by can could did do does for from had has have how i if in is it its me much many my of on or our please should tell that the their them there these they this to was we were what when where which who why will with would you your").split(" "));

export function terms(text) {
    const normalized = text.toLowerCase()
        .replace(/\bx[\s-]?days?\b/g, "xday")
        .replace(/\bpay[\s-]+back\b/g, "payback");
    return (normalized.match(/[a-z0-9]+(?:-[a-z0-9]+)*/g) || [])
        .filter(word => word.length > 1 && !STOP.has(word))
        .map(word => word.length > 4 && word.endsWith("ies") ? word.slice(0, -3) + "y" :
            word.length > 4 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word);
}

function references(text) {
    return [...text.matchAll(/\b(?:(?:PWA\s+)?Sections?\s+|PWA\s+)(\d+)/gi)].map(match => {
        const suffix = text.slice(match.index + match[0].length);
        const compact = suffix.match(/^((?:\.[A-Za-z0-9]+)+)/);
        const spaced = suffix.match(/^\s+([A-Z])\.(?:\s*(\d+)\.)?(?:\s*([a-z])\.)?(?:\s*(\d+)\))?/);
        match[2] = compact?.[1] || (spaced ? "." + spaced.slice(1).filter(Boolean).join(".") : "");
        return match;
    });
}

function matchesReference(passage, reference) {
    if (passage.document !== "PWA" || passage.sectionNumber !== reference[1]) return false;
    const parts = reference[2].split(".").filter(Boolean);
    const headings = passage.heading.toUpperCase().split(" > ");
    let position = 0;
    return parts.every(part => {
        const found = headings.findIndex((heading, i) => i >= position &&
            (heading.startsWith(part.toUpperCase() + ".") || heading.startsWith(part.toUpperCase() + " ")));
        // Lettered subparagraphs are often plain body text in these exports.
        if (found === -1) return position > 0 &&
            new RegExp(`(?:^|\\n)\\s*${part}[.)]\\s`, "i").test(passage.content);
        position = found + 1;
        return true;
    });
}

function hasRuleText(passage) {
    // OCR/Markdown exports include standalone headings that are not evidence.
    return passage.content.replace(/^#{1,6}[^\n]*$/gm, "").trim().length > 0 ||
        passage.content.length >= 80 ||
        /\b(means|shall|must|will|may|receives?|entitled)\b/i.test(passage.content);
}

export function sourceMetadata(section) {
    const srh = /^SRH\s*-/i.test(section.filename);
    const mou = /^MOU\s*-/i.test(section.filename);
    return {
        document: srh ? "SRH" : mou ? "MOU" : "PWA",
        title: section.filename.replace(/\.md$/i, ""),
        sectionNumber: srh ? null : section.filename.match(/^(\d+)\s*[-–]/)?.[1] || null,
    };
}

// Index the entire document, not just the first 8,000 characters used by the
// legacy coarse section embeddings. Paragraph/heading context stays with each chunk.
export function buildPassageIndex(sections, maxChars = 2800) {
    const passages = [];
    for (const section of sections) {
        const metadata = sourceMetadata(section);
        const headings = [];
        let text = "", heading = "";
        const add = () => {
            if (!text.trim()) return;
            const content = text.trim();
            passages.push({
                id: crypto.createHash("sha256").update(section.filename + ":" + passages.length + ":" + content).digest("hex").slice(0, 16),
                filename: section.filename, ...metadata, heading, content,
                order: passages.length,
            });
            text = "";
        };
        for (const line of section.content.split("\n")) {
            let match = line.match(/^(#{1,6})\s+(.+)/);
            // OCR marked inline cross-references as level-one headings. They
            // must not replace the enclosing section/provision hierarchy.
            if (match && /^Sections?\s+\d+\s+[A-Z]/i.test(match[2])) match = null;
            if (match && metadata.document === "PWA" && metadata.sectionNumber !== "30" &&
                match[1].length === 1 && !/^SECTION\s+\d+\s*$/i.test(match[2])) match = null;
            if (match) {
                add();
                headings.length = match[1].length - 1;
                headings[match[1].length - 1] = match[2];
                heading = headings.filter(Boolean).join(" > ");
            }
            // Very long source lines are split without dropping any text.
            for (let start = 0; start < Math.max(line.length, 1); start += maxChars) {
                const part = line.slice(start, start + maxChars);
                if (text.length + part.length + 1 > maxChars) add();
                text += part + "\n";
            }
        }
        add();
    }
    const frequencies = new Map();
    let totalLength = 0;
    for (const passage of passages) {
        // Inherited headings give useful context, but repeating their topic
        // words in every tiny child clause previously overwhelmed actual rules.
        passage.words = terms(passage.content);
        passage.counts = new Map();
        for (const word of passage.words) passage.counts.set(word, (passage.counts.get(word) || 0) + 1);
        for (const word of passage.counts.keys()) frequencies.set(word, (frequencies.get(word) || 0) + 1);
        totalLength += passage.words.length;
    }
    return { passages, frequencies, averageLength: totalLength / Math.max(passages.length, 1) };
}

export function rankPassages(index, queries, semanticSections = [], { limit = 24, maxChars = 60000 } = {}) {
    const queryTerms = [...new Set(queries.flatMap(terms))].slice(0, 100);
    const semantic = new Map(semanticSections.map(item => [item.section.filename, item.score]));
    const allRankings = index.passages.map(passage => {
        let lexical = 0, matched = 0;
        for (const word of queryTerms) {
            const frequency = passage.counts.get(word) || 0;
            if (!frequency) continue;
            matched++;
            const df = index.frequencies.get(word) || 0;
            const idf = Math.log(1 + (index.passages.length - df + 0.5) / (df + 0.5));
            lexical += idf * frequency * 2.2 /
                (frequency + 1.2 * (0.25 + 0.75 * passage.words.length / Math.max(index.averageLength, 1)));
        }
        const coverage = matched / Math.max(queryTerms.length, 1);
        const semanticScore = semantic.get(passage.filename) || 0;
        // A section-level vector alone is never enough evidence for a passage.
        return { passage, lexical, score: lexical * (1 + coverage) + (lexical > 0 ? Math.max(0, semanticScore) * 2 : 0) };
    });
    const rankings = allRankings.filter(row => row.lexical > 0 &&
        hasRuleText(row.passage) &&
        queryTerms.filter(word => row.passage.counts.has(word)).length >= Math.min(2, queryTerms.length))
        .sort((a, b) => b.score - a.score);

    // An explicit section number also brings the best passages from that section
    // into the pool, rather than trusting a possibly ambiguous numeric keyword.
    const explicit = references(queries.join(" "));
    const selected = [];
    const ids = new Set();
    let chars = 0;
    const add = row => {
        const length = row ? row.passage.content.length + row.passage.heading.length + row.passage.title.length + 80 : 0;
        if (!row || ids.has(row.passage.id) || selected.length >= limit ||
            chars + length > maxChars) return;
        ids.add(row.passage.id);
        selected.push(row);
        chars += length;
    };
    const addReference = reference => {
        allRankings.filter(row => matchesReference(row.passage, reference) &&
            hasRuleText(row.passage) && (reference[2] || row.lexical > 0))
            .sort((a, b) => b.score - a.score).slice(0, 2).forEach(add);
    };
    for (const reference of explicit.slice(0, 6)) addReference(reference);
    rankings.filter(row => row.passage.document === "PWA" &&
        /\bDefinitions\b/i.test(row.passage.heading)).slice(0, 2).forEach(add);
    // Preserve the core rule/cross-reference seeds before adding supplements.
    rankings.filter(row => row.passage.document === "PWA").slice(0, 3).forEach(add);
    // Contract amendments must not be crowded out by the much larger base
    // agreement or handbook. Only lexically relevant MOU rules are preferred.
    rankings.filter(row => row.passage.document === "MOU" &&
        row.score >= (rankings[0]?.score || 0) * 0.5).slice(0, 4).forEach(add);
    const selectedMous = new Set(selected.filter(row => row.passage.document === "MOU")
        .map(row => row.passage.filename));
    // Keep this supplement's explicit implementation conditions with its rules.
    // The signing date alone does not establish that programming was completed.
    for (const filename of selectedMous) {
        allRankings.filter(row => row.passage.filename === filename &&
            /\bParagraphs 1\. and 2\. of this MOU will become effective/.test(row.passage.content))
            .forEach(add);
    }
    // Preserve a broad set of strong matches before filling remaining slots.
    const perDocument = new Map();
    for (const row of rankings) {
        const count = perDocument.get(row.passage.filename) || 0;
        if (count < 6) { add(row); perDocument.set(row.passage.filename, count + 1); }
        if (selected.length >= Math.min(limit, 14)) break;
    }
    // Include immediate context where a proviso/exception follows a matching rule.
    const strongest = [...selected];
    // Resolve references from the strongest rules before using remaining space
    // for neighbors. This keeps a short rule's essential exception available.
    const crossReferences = strongest.slice(0, 4).flatMap(row =>
        references(row.passage.content).filter(reference => reference[2]).slice(0, 2));
    for (const reference of crossReferences) addReference(reference);
    for (const row of strongest.slice(0, 4)) {
        for (const offset of [-1, 1]) {
            const neighbor = index.passages[row.passage.order + offset];
            if (neighbor?.filename === row.passage.filename) {
                add({ passage: neighbor, lexical: 0, score: row.score * 0.8 });
            }
        }
    }
    return selected.map((row, position) => ({
        sourceId: `S${position + 1}`,
        ...row.passage,
        score: row.score,
        // Token maps remain internal, never sent to Gemini or the browser.
        words: undefined, counts: undefined,
    }));
}
