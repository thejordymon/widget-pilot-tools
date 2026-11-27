import { GoogleGenAI } from "@google/genai";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { buildPassageIndex, rankPassages } from "./server/pwaRetrieval.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SECTIONS_DIR = path.join(__dirname, "pwa_sections", "processed_markdown");
const EMBEDDINGS_CACHE_FILE = path.join(__dirname, "pwa_embeddings_cache.json");

let sections = [];
let embeddings = [];
let isInitialized = false;
let initializationError = null;
let initializing = null;
let passageIndex = null;

function computeSectionsHash(sections) {
    const hash = crypto.createHash('md5');
    for (const s of sections) {
        hash.update(s.filename);
        hash.update(s.content);
    }
    return hash.digest('hex');
}

function cosineSimilarity(a, b) {
    if (a.length !== b.length) throw new Error("Embedding dimensions do not match");
    let dotProduct = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < a.length; i++) {
        dotProduct += a[i] * b[i];
        normA += a[i] * a[i];
        normB += b[i] * b[i];
    }
    return normA && normB ? dotProduct / (Math.sqrt(normA) * Math.sqrt(normB)) : 0;
}

async function generateEmbedding(ai, text, timeout = 30000) {
    const truncatedText = text.slice(0, 8000);
    const response = await ai.models.embedContent({
        model: "gemini-embedding-001",
        contents: truncatedText,
        config: { httpOptions: { timeout } },
    });
    if (response.embeddings && response.embeddings[0] && response.embeddings[0].values) {
        return response.embeddings[0].values;
    } else if (response.embedding && response.embedding.values) {
        return response.embedding.values;
    } else {
        throw new Error("Unexpected embedding API response format");
    }
}

async function loadSections() {
    const files = fs.readdirSync(SECTIONS_DIR)
        .filter(f => f.endsWith('.md'))
        .sort((a, b) => {
            const numA = parseInt(a.split(' ')[0]) || 0;
            const numB = parseInt(b.split(' ')[0]) || 0;
            return numA - numB;
        });

    const loadedSections = [];
    for (const file of files) {
        const filePath = path.join(SECTIONS_DIR, file);
        const content = fs.readFileSync(filePath, 'utf-8');
        const sectionNum = file.split(' ')[0];
        const title = file.replace(/^\d+\s*[-–]\s*/, '').replace('.md', '');
        
        loadedSections.push({
            id: sectionNum,
            title: title,
            filename: file,
            content: content,
            preview: content.slice(0, 500) + '...'
        });
    }
    return loadedSections;
}

async function initializeIndex(apiKey) {
    if (isInitialized) return { success: true, sectionsCount: sections.length };
    
    if (!apiKey) {
        const error = "No API key provided for PWA search initialization";
        console.error(error);
        initializationError = error;
        return { success: false, error };
    }

    const ai = new GoogleGenAI({ apiKey });

    try {
        console.log("Loading PWA sections...");
        sections = await loadSections();
        if (!sections.length) throw new Error("No PWA/SRH documents are installed");
        passageIndex = buildPassageIndex(sections);
        console.log(`Loaded ${sections.length} sections`);

        if (fs.existsSync(EMBEDDINGS_CACHE_FILE)) {
            console.log("Loading cached embeddings...");
            let cache;
            try {
                cache = JSON.parse(fs.readFileSync(EMBEDDINGS_CACHE_FILE, 'utf-8'));
            } catch {
                console.warn("Invalid PWA embeddings cache; rebuilding it.");
            }
            const currentHash = computeSectionsHash(sections);
            if (cache && cache.sectionsHash === currentHash &&
                (!cache.embeddingModel || cache.embeddingModel === "gemini-embedding-001") &&
                Array.isArray(cache.embeddings) && cache.embeddings.length === sections.length &&
                cache.embeddings.every(vector => Array.isArray(vector) && vector.length > 0 &&
                    vector.length === cache.embeddings[0].length && vector.every(Number.isFinite))) {
                embeddings = cache.embeddings;
                isInitialized = true;
                initializationError = null;
                console.log("Embeddings loaded from cache");
                return { success: true, sectionsCount: sections.length, cached: true };
            } else {
                console.log("Cache invalidated - section content changed");
            }
        }

        console.log("Generating embeddings for all sections...");
        embeddings = [];
        for (let i = 0; i < sections.length; i++) {
            const section = sections[i];
            console.log(`Embedding section ${i + 1}/${sections.length}: ${section.title}`);
            const embedding = await generateEmbedding(ai, section.content);
            embeddings.push(embedding);
            await new Promise(r => setTimeout(r, 100));
        }

        const sectionsHash = computeSectionsHash(sections);
        fs.writeFileSync(EMBEDDINGS_CACHE_FILE, JSON.stringify({
            sections: sections.map(s => s.filename),
            sectionsHash: sectionsHash,
            embeddingModel: "gemini-embedding-001",
            embeddings: embeddings,
            generatedAt: new Date().toISOString()
        }));
        console.log("Embeddings cached to disk");

        isInitialized = true;
        initializationError = null;
        return { success: true, sectionsCount: sections.length, cached: false };
    } catch (error) {
        console.error("Failed to initialize PWA search:", error.message);
        initializationError = error.message;
        return { success: false, error: error.message };
    }
}

async function initializeSearch(apiKey) {
    if (isInitialized) return { success: true, sectionsCount: sections.length };
    if (!initializing) {
        initializing = initializeIndex(apiKey).finally(() => { initializing = null; });
    }
    return initializing;
}

function getInitializationError() {
    return initializationError;
}

async function searchSections(query, apiKey, topK = 10) {
    if (!isInitialized) {
        await initializeSearch(apiKey);
    }

    if (!isInitialized || sections.length === 0) {
        throw new Error("PWA search not initialized");
    }

    const ai = new GoogleGenAI({ apiKey });

    try {
        const queryEmbedding = await generateEmbedding(ai, query, 8000);

        const similarities = embeddings.map((emb, idx) => ({
            index: idx,
            score: cosineSimilarity(queryEmbedding, emb)
        }));

        similarities.sort((a, b) => b.score - a.score);

        const topResults = similarities.slice(0, topK).map(sim => ({
            section: sections[sim.index],
            score: sim.score
        }));

        return { results: topResults };
    } catch (error) {
        throw new Error("PWA semantic search unavailable", { cause: error });
    }
}

async function searchPassages(question, queries, apiKey) {
    if (!isInitialized) await initializeSearch(apiKey);
    if (!isInitialized || !passageIndex) throw new Error("PWA source documents are unavailable");
    let semantic = [];
    try {
        semantic = (await searchSections(question, apiKey, 10)).results;
    } catch {
        // This is still retrieval from the SAME installed documents, not
        // substitute/sample data. A failed optional vector boost must not
        // prevent searching the full local source text.
        console.warn("PWA semantic boost unavailable; using the full-text source index.");
    }
    return rankPassages(passageIndex, [question, ...queries], semantic);
}

function getAllSections() {
    return sections;
}

function getSectionByNumber(num) {
    return sections.find(s => s.id === String(num));
}

function isReady() {
    return isInitialized;
}

export {
    initializeSearch,
    searchSections,
    searchPassages,
    getAllSections,
    getSectionByNumber,
    isReady,
    getInitializationError
};
