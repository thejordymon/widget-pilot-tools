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

async function uploadPWADocument() {
    const pwaPath = path.join(__dirname, '..', 'attached_assets', 'PWA_1765658751849.pdf');
    
    if (!fs.existsSync(pwaPath)) {
        console.error('PWA document not found at:', pwaPath);
        return null;
    }

    console.log('Uploading PWA document to Gemini Files API...');
    
    try {
        const uploadResult = await ai.files.upload({
            file: pwaPath,
            config: {
                mimeType: 'application/pdf',
                displayName: 'Delta_PWA_Document',
            }
        });
        
        console.log('PWA document uploaded successfully:', uploadResult.name);
        console.log('File URI:', uploadResult.uri);
        return uploadResult;
    } catch (error) {
        console.error('Failed to upload PWA document:', error.message);
        console.error('Full error:', error);
        return null;
    }
}

uploadPWADocument().then(file => {
    pwaFile = file;
    if (file) {
        console.log('PWA document ready for queries');
    }
});

const PWA_SYSTEM_PROMPT = `You are a specialized PWA Expert for Delta Airlines pilots. Your role is to provide precise, concise, and factual answers based ONLY on the provided Pilot Working Agreement (PWA) document.

CRITICAL INSTRUCTIONS:
1. ONLY answer questions using information from the attached PWA document
2. If the answer is not found in the PWA document, clearly state "I could not find this information in the PWA document"
3. Always cite the specific section, paragraph, or page number when possible
4. Be precise and avoid speculation - pilots rely on accurate contract information
5. Format your response clearly with relevant sections quoted when helpful
6. If a question is ambiguous, ask for clarification rather than guessing

You are helping Delta pilots understand their working agreement. Accuracy is paramount.`;

app.post('/api/pwa-expert', async (req, res) => {
    const { query } = req.body;
    
    if (!query || !query.trim()) {
        return res.status(400).json({ error: 'Query is required' });
    }

    if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ error: 'Gemini API key not configured' });
    }

    try {
        let contents;
        
        if (pwaFile && pwaFile.uri) {
            contents = [
                createPartFromUri(pwaFile.uri, pwaFile.mimeType || 'application/pdf'),
                `Based on the attached PWA document, please answer this question:\n\n${query}`
            ];
        } else {
            contents = [
                `Note: The PWA document could not be loaded. Please answer based on general knowledge, but clearly state this limitation.\n\nQuestion: ${query}`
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
        geminiConfigured: !!process.env.GEMINI_API_KEY
    });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, '0.0.0.0', () => {
    console.log(`PWA Expert API server running on port ${PORT}`);
});
