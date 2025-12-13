import express from 'express';
import cors from 'cors';
import { GoogleGenAI, createUserContent, createPartFromUri } from '@google/genai';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());
app.use(express.json());

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

let pwaFile = null;
let srhFile = null;

async function uploadDocuments() {
    const pwaPath = path.join(__dirname, '..', 'attached_assets', 'PWA_1765658751849.pdf');
    const srhPath = path.join(__dirname, '..', 'attached_assets', 'scheduling-reference-handbook_1765662910789.pdf');
    
    // Upload PWA Document
    if (fs.existsSync(pwaPath)) {
        console.log('Uploading PWA document to Gemini Files API...');
        try {
            pwaFile = await ai.files.upload({
                file: pwaPath,
                config: { mimeType: 'application/pdf', displayName: 'Delta_PWA_Document' }
            });
            console.log('PWA document uploaded:', pwaFile.uri);
        } catch (error) {
            console.error('Failed to upload PWA document:', error.message);
        }
    }

    // Upload Scheduling Reference Handbook
    if (fs.existsSync(srhPath)) {
        console.log('Uploading Scheduling Reference Handbook to Gemini Files API...');
        try {
            srhFile = await ai.files.upload({
                file: srhPath,
                config: { mimeType: 'application/pdf', displayName: 'Delta_Scheduling_Reference_Handbook' }
            });
            console.log('SRH document uploaded:', srhFile.uri);
        } catch (error) {
            console.error('Failed to upload SRH document:', error.message);
        }
    }

    if (pwaFile || srhFile) {
        console.log('Documents ready for queries');
    }
}

uploadDocuments();

const PWA_SYSTEM_PROMPT = `You are a specialized PWA Expert for Delta Airlines pilots. Your role is to provide precise, concise, and factual answers based on the provided documents:
1. The Pilot Working Agreement (PWA) - the official contract
2. The Scheduling Reference Handbook (SRH) - a detailed reference guide prepared by the MEC Scheduling Committee

CRITICAL INSTRUCTIONS:
1. ONLY answer questions using information from the attached documents
2. If the answer is not found in either document, clearly state "I could not find this information in the provided documents"
3. Always cite the specific section, paragraph, or page number when possible
4. Indicate which document you're referencing (PWA or SRH)
5. Be precise and avoid speculation - pilots rely on accurate contract information
6. Format your response clearly with relevant sections quoted when helpful
7. If a question is ambiguous, ask for clarification rather than guessing

You are helping Delta pilots understand their working agreement and scheduling rules. Accuracy is paramount.`;

app.post('/api/pwa-expert', async (req, res) => {
    const { query } = req.body;
    
    if (!query || !query.trim()) {
        return res.status(400).json({ error: 'Query is required' });
    }

    if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ error: 'Gemini API key not configured' });
    }

    try {
        let contents = [];
        
        // Add document references
        if (pwaFile && pwaFile.uri) {
            contents.push(createPartFromUri(pwaFile.uri, pwaFile.mimeType || 'application/pdf'));
        }
        if (srhFile && srhFile.uri) {
            contents.push(createPartFromUri(srhFile.uri, srhFile.mimeType || 'application/pdf'));
        }
        
        if (contents.length > 0) {
            contents.push(`Based on the attached documents (PWA and Scheduling Reference Handbook), please answer this question:\n\n${query}`);
        } else {
            contents = [
                `Note: The documents could not be loaded. Please answer based on general knowledge, but clearly state this limitation.\n\nQuestion: ${query}`
            ];
        }

        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: contents,
            config: {
                systemInstruction: PWA_SYSTEM_PROMPT,
            }
        });

        const answer = response.text || 'Unable to generate a response.';
        
        res.json({ 
            answer,
            documentLoaded: !!(pwaFile && pwaFile.uri)
        });
    } catch (error) {
        console.error('Gemini API error:', error);
        res.status(500).json({ 
            error: 'Failed to get response from PWA Expert',
            details: error.message 
        });
    }
});

app.get('/api/health', (req, res) => {
    res.json({ 
        status: 'ok',
        pwaDocumentLoaded: !!(pwaFile && pwaFile.uri),
        srhDocumentLoaded: !!(srhFile && srhFile.uri),
        geminiConfigured: !!process.env.GEMINI_API_KEY
    });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, '0.0.0.0', () => {
    console.log(`PWA Expert API server running on port ${PORT}`);
});
