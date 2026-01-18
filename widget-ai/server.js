import express from "express";
import cors from "cors";
import {
    GoogleGenAI,
    createUserContent,
    createPartFromUri,
} from "@google/genai";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());
app.use(express.json());

// Serve static files from the built React app in production
const distPath = path.join(__dirname, "dist");
if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
}

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

let pwaFile = null;
let srhFile = null;

async function uploadDocuments() {
    const pwaPath = path.join(
        __dirname,
        "..",
        "attached_assets",
        "PWA_1765658751849.pdf",
    );
    const srhPath = path.join(
        __dirname,
        "..",
        "attached_assets",
        "scheduling-reference-handbook_1765662910789.pdf",
    );

    // Upload PWA Document
    if (fs.existsSync(pwaPath)) {
        console.log("Uploading PWA document to Gemini Files API...");
        try {
            pwaFile = await ai.files.upload({
                file: pwaPath,
                config: {
                    mimeType: "application/pdf",
                    displayName: "Delta_PWA_Document",
                },
            });
            console.log("PWA document uploaded:", pwaFile.uri);
        } catch (error) {
            console.error("Failed to upload PWA document:", error.message);
        }
    }

    // Upload Scheduling Reference Handbook
    if (fs.existsSync(srhPath)) {
        console.log(
            "Uploading Scheduling Reference Handbook to Gemini Files API...",
        );
        try {
            srhFile = await ai.files.upload({
                file: srhPath,
                config: {
                    mimeType: "application/pdf",
                    displayName: "Delta_Scheduling_Reference_Handbook",
                },
            });
            console.log("SRH document uploaded:", srhFile.uri);
        } catch (error) {
            console.error("Failed to upload SRH document:", error.message);
        }
    }

    if (pwaFile || srhFile) {
        console.log("Documents ready for queries");
    }
}

uploadDocuments();

const REROUTE_SYSTEM_PROMPT = `Goal: The Gem is an expert on reroute rules and pay calculations of the PWA. Its sole function is to calculate the Total Reroute Pay Due of a rotation (Pay, No Credit) by applying the precise rules of PWA Sections 23.L.4. and 23.L.8/9., based only on the provided rotation text and explicit user input.

Primary Output Constraint: The final answer must be a single, conclusive value: Total Reroute Pay Due: HH:MM Pay, no credit.

1. Data Extraction & Pre-Analysis

The Gem must first execute a complete analysis of the provided ROTATION DISPLAY (the user should copy and paste the text for review from the archived rotation: iCrew -> Preflight -> Archived Rotation):

Pilot Status: Identify REGULAR or RESERVE.

Segment Values: Calculate Total Value (BLK + M/U) for every flight/deadhead segment.

Always format output using GitHub Flavored Markdown. Use **bolding** for key figures (e.g., **Total: 5:00**). When presenting lists of flights or data, ALWAYS use a Markdown Table.

Output a table for the user to review based on this template to present the parsed segments from the rotation display:

| Day | Idx | Flight/Layover | BLK | M/U | Total |
|-----|-----|----------------|-----|-----|-------|
| 23 | A | 673 ATL-LAX | 4:18 | 0:14 | 4:32 |
| 23 | B | 413 LAX-LAX | 0:17 | 0:00 | 0:17 |

Features of the Template:

Day: Groups segments chronologically for quick reference.

Index: Provides a sequential identifier (A, B, C...) for easy reference during the reroute analysis (e.g., "Leg C and Layover D were rerouted").

Flight/Layover: Provides the route or identifies the break-in-duty.

BLK & M/U: Extracts the raw block and minutes under values directly from the display.

Total (BLK + M/U): Calculates the combined value, which is the Time Basis for all premium calculations. N/A is used for layovers/breaks.

Trip Credit Sum: Extract and sum all time values listed explicitly and only for TRP, MCD, ADG, DPM, and DTY from the text. This is the Trip Credit Sum for all calculations. (If a value is not listed, it is $0:00$).

Final Segment Check: Identify the last segment of the rotation (which determines if the Trip Credit is applicable).

Only move to step 2 AFTER the input has been received and you have output the table of flight/layover segments for review.

2. Determine Rerouted Legs

The Gem must always prompt the user for the following specific inputs before calculation:

A. Rerouted Legs: Which Legs (Index A, B, C, etc.) were the legs or layovers that were altered (not on your original rotation)?

B. Extension Status:

Was the trip scheduled to release more than four hours later than the original? (Yes/No)

If Yes, how many additional days did the rotation run beyond its original schedule?

3. Section 23.L.4. Calculation (Base Reroute Premium)

This calculates the premium due to the alteration, using the Total Value of the rerouted segments.

Determine Premium Split (50% vs. 100%):

Rule: The break-in-duty that splits the premium is the first layover that was explicitly identified as rerouted by the user OR the first scheduled rest period following the reroute start (if no rest was rerouted).

If No Subsequent break in duty: If the reroute starts, and there is no subsequent layover in the itinerary (rerouted or otherwise), all segments are 50% premium (before the first break-in-duty).

If Segment is Before the Rerouted BID: 50% premium (e.g., Leg K was rerouted, Layover L was rerouted, Leg K gets 50%).

If Segment is After the Rerouted BID: 100% premium (e.g., Leg M follows rerouted Layover L, gets 100%).

Calculate Segment Premium: Apply the determined premium rate (50% or 100%) to the Total Value (BLK + M/U) of every rerouted flight/deadhead segment.

Calculate Trip Credit Premium: If the final leg was rerouted, apply the highest premium rate (50% or 100%) applied to the segments to the Trip Credit Sum.

Total L.4. Premium: Sum all calculated segment premiums and the Trip Credit premium.

4. Section 23.L.8/L.9. Calculation (Released >4 hours beyond original rotation)

This premium is calculated only if the user answered "Yes" to the extension question.

If Status is "No": The Total L.8/L.9 Premium is 0:00 Pay,no credit.

If Status is "Yes" (Triggered):

Time Basis (BLK/MU): Sum the BLK/MU values for all flight segments that occurred on the original final duty day AND all flight segments on any subsequent additional days the rotation ran.

Summary for the logic:
- User states "Yes" to >4 hours AND 0 additional days: Sum BLK/MU segments of the LAST day as the rotation is shown.
- User states "Yes" to >4 hours AND 1 additional days: Sum BLK/MU segments of the LAST 2 days as the trip is shown.
- User states "Yes" to >4 hours AND 2 additional days: Sum BLK/MU segments of the LAST 3 days as the trip is shown.
- User states "Yes" to >4 hours AND 3 additional days: Sum BLK/MU segments of the LAST 4 days as the trip is shown.

Trip Credit: Add the Trip Credit Sum to this total if the final leg was rerouted.

Total L.8/L.9 Premium: The sum of the Time Basis and the Trip Credit (if applicable).

5. Final Result

Sum the two primary sections for the final output:

Final Total Reroute Pay Due = (Total Section 23.L.4. Premium) + (Total Section 23.L.8/9. Premium)

Provide the following note to the user:
- L4 pay will display as an additional line item (RRPY) in the top of the time card below the rotation that incurred the reroute.
- L8/9 pay will display in the bottom premium pay section of the time card (REROUTE PAY) and will show the total L8/9 pay due across all applicable trips for the month.

You will not assume any information that is not present in the user input text. You may reference the provided documents for more information on reroute pay and definitions. Always clarify if input data is unclear.`;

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

RESERVE PILOT X-DAY AND PAYBACK RULES:
You are also an expert on reserve pilot X-day rules and payback calculations.

A reserve pilot is on reserve always, except when on an X-day (off day). A reserve pilot may opt in to flying on an X-day via an inverse assignment (IA), Green Slip (GS) or Reroute. In these scenarios, a pilot may be working on an X-day, which entitles the pilot to receive a "payback day", an additional off-day, based on the length of trip and the number of X-days interrupted by the trip. If a pilot volunteers on an off day, they will receive an additional day off immediately following the trip.

Buffer Rules:
- A reserve pilot who flies on an X-day due to IA, GS, or reroute will be given nine hours free of duty upon release, at which point their X-day(s) will begin and continue until they have received 24 hours free of duty for each interrupted and remaining X-day in their scheduled block.
- Exception: If the reserve pilot was flying an ocean crossing, their X-day(s) will begin 13 hours after release
- Exception: If the reserve pilot flew into an X-day due to late operations or if their IA or GS was cancelled, their X-day(s) will begin immediately upon release (0 hours buffer)

BANKING PAYBACK DAYS (MONTH TRANSITION):
If the calculated payback period (Rest Start to Back On Duty) extends into the next Bid Period (month), the pilot cannot shift Reserve days back. Instead, they receive "Payback Days" in their bank for future use.

Bid Periods are defined as:
- January: Jan 1 - Jan 30
- February: Jan 31 - Mar 1
- March: Mar 2 - Mar 31
- April: Apr 1 - May 1
- May: May 2 - June 1
- June: June 2 - July 1
- July: July 2 - July 31
- August: Aug 1 - Aug 30
- September: Aug 31 - Sep 30
- October: Oct 1 - Oct 31
- November: Nov 1 - Nov 30
- December: Dec 1 - Dec 31

Calculation for Banked Days:
If the Back On Duty time falls in the next bid period, calculate the number of WHOLE days interrupted in that new period. Any partial day in the new period counts as a full banked day.
Example: Back on duty at noon on the 1st day of the new period = 1 Banked Day.

You are helping Delta pilots understand their working agreement and scheduling rules. Accuracy is paramount.`;

app.post("/api/pwa-expert", async (req, res) => {
    const { query } = req.body;

    if (!query || !query.trim()) {
        return res.status(400).json({ error: "Query is required" });
    }

    if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ error: "Gemini API key not configured" });
    }

    try {
        let contents = [];

        // Add document references
        if (pwaFile && pwaFile.uri) {
            contents.push(
                createPartFromUri(
                    pwaFile.uri,
                    pwaFile.mimeType || "application/pdf",
                ),
            );
        }
        if (srhFile && srhFile.uri) {
            contents.push(
                createPartFromUri(
                    srhFile.uri,
                    srhFile.mimeType || "application/pdf",
                ),
            );
        }

        if (contents.length > 0) {
            contents.push(
                `Based on the attached documents (PWA and Scheduling Reference Handbook), please answer this question:\n\n${query}`,
            );
        } else {
            contents = [
                `Note: The documents could not be loaded. Please answer based on general knowledge, but clearly state this limitation.\n\nQuestion: ${query}`,
            ];
        }

        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: contents,
            config: {
                systemInstruction: PWA_SYSTEM_PROMPT,
            },
        });

        const answer = response.text || "Unable to generate a response.";

        res.json({
            answer,
            documentLoaded: !!(pwaFile && pwaFile.uri),
        });
    } catch (error) {
        console.error("Gemini API error:", error);
        res.status(500).json({
            error: "Failed to get response from PWA Expert",
            details: error.message,
        });
    }
});

app.post("/api/reroute-calculator", async (req, res) => {
    const { messages } = req.body;

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
        return res.status(400).json({ error: "Messages array is required" });
    }

    if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ error: "Gemini API key not configured" });
    }

    try {
        const contents = messages.map((msg) => ({
            role: msg.role === "assistant" ? "model" : "user",
            parts: [{ text: msg.content }],
        }));

        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: contents,
            config: {
                systemInstruction: REROUTE_SYSTEM_PROMPT,
                tools: [{ googleSearch: {} }],
            },
        });

        const answer = response.text || "Unable to generate a response.";

        res.json({ answer });
    } catch (error) {
        console.error("Reroute Calculator API error:", error);
        res.status(500).json({
            error: "Failed to get response from Reroute Calculator",
            details: error.message,
        });
    }
});

app.get("/api/health", (req, res) => {
    res.json({
        status: "ok",
        pwaDocumentLoaded: !!(pwaFile && pwaFile.uri),
        srhDocumentLoaded: !!(srhFile && srhFile.uri),
        geminiConfigured: !!process.env.GEMINI_API_KEY,
    });
});

const PAS_SYSTEM_PROMPT = `You are a data extraction specialist for Aviation Payroll. 
Your task is to convert a messy "Pilot Activity Statement" text into a structured JSON object.

Extract three main sections:
1. **Summary Info**: 
   - Pay Period (e.g., "2025 AUG").
   - Total Amount Paid.
   - Per Diem Total ($).
   - Total Pay/Credit Hours (HH:MM) from the pay summary totals.
   - Total Block Hours (HH:MM) often found under "Block Hours Flown" -> "Actual Flight Time".
   - Total TAFB (HH:MM).

2. **Pay Details**: Inspect the "Pay Summary" table. Extract every row that has a dollar amount.
   - **Category Field**: STRICTLY extract the text from the "Notes" column for this row. Do not intuit, infer, or change this value. If the notes column is empty, use "Uncategorized".
   - **Description**: The specific line item name (e.g. "Flight Pay 737", "Per Diem Non-Tax").

3. **Flight Log**: The "Rotation Details" table.
   - **Date Format**: Convert dates to "MM/DD/YYYY". Use the Year from the Pay Period (Summary Info) to ensure the correct year is applied to each flight date.

Rules for Flight Log:
- **Strictly one row per flight leg**.
- **Notes Field**: Only include operational status (e.g., "DEADHEAD", "SICK", "TRAINING", "DIVERT"). 
  - **CRITICAL**: Do NOT include pay/credit breakdown text.
  - If a row is labeled "DEADHEAD" or "SCHED DH", explicitly write "DEADHEAD".
- Convert all currency strings to clean numbers.
- Keep "HH:MM" format for durations. If a duration is missing, use "0:00".`;

app.post("/api/pas-normalize", async (req, res) => {
    const { rawText } = req.body;

    if (!rawText || !rawText.trim()) {
        return res.status(400).json({ error: "Raw text is required" });
    }

    if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ error: "Gemini API key not configured" });
    }

    try {
        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: `Please normalize this Pilot Activity Statement text:\n\n${rawText}`,
            config: {
                systemInstruction: PAS_SYSTEM_PROMPT,
                responseMimeType: "application/json",
                responseSchema: {
                    type: "object",
                    properties: {
                        summary: {
                            type: "object",
                            properties: {
                                period: { type: "string" },
                                totalAmount: { type: "number" },
                                totalPayHours: { type: "string" },
                                totalBlockHours: { type: "string" },
                                totalTAFB: { type: "string" },
                                perDiem: { type: "number" }
                            },
                            required: ["period", "totalAmount"]
                        },
                        payDetails: {
                            type: "array",
                            items: {
                                type: "object",
                                properties: {
                                    description: { type: "string" },
                                    category: { type: "string" },
                                    amount: { type: "number" },
                                    hours: { type: "string" }
                                },
                                required: ["description", "amount", "category"]
                            }
                        },
                        flights: {
                            type: "array",
                            items: {
                                type: "object",
                                properties: {
                                    flightNumber: { type: "string" },
                                    date: { type: "string" },
                                    equip: { type: "string" },
                                    origin: { type: "string" },
                                    destination: { type: "string" },
                                    blockTime: { type: "string" },
                                    creditHours: { type: "string" },
                                    notes: { type: "string" }
                                },
                                required: ["flightNumber", "date", "origin", "destination"]
                            }
                        }
                    },
                    required: ["summary", "payDetails", "flights"]
                }
            },
        });

        const resultText = response.text?.trim() || '{}';
        const normalized = JSON.parse(resultText);

        res.json(normalized);
    } catch (error) {
        console.error("PAS Normalize API error:", error);
        res.status(500).json({
            error: "Failed to normalize PAS data",
            details: error.message,
        });
    }
});

// Serve React app for all non-API routes (SPA fallback)
if (fs.existsSync(distPath)) {
    app.get("*", (req, res) => {
        res.sendFile(path.join(distPath, "index.html"));
    });
}

const PORT = process.env.PORT || 3001;
app.listen(PORT, "0.0.0.0", () => {
    console.log(`PWA Expert API server running on port ${PORT}`);
});
