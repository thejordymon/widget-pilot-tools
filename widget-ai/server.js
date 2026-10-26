import express from "express";
import cors from "cors";
import rateLimit from "express-rate-limit";
import crypto from "crypto";
import { GoogleGenAI } from "@google/genai";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
    initializeSearch,
    searchSections,
    isReady,
    getInitializationError,
} from "./pwaSearchService.js";
import nodemailer from "nodemailer";
import { createClient } from "@supabase/supabase-js";
import { createAdminUploadRouter } from "./server/adminUploadRouter.js";
import { configureProxyTrust } from "./server/proxyTrust.js";
import {
    parseCSV,
    parseProjectionCSV,
    parseBidDataCSV,
    parseAECSV,
    cleanId,
} from "./src/seniority/utils/dataProcessor.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
configureProxyTrust(app);
app.use(cors());
// Apply 64kb JSON limit globally, but skip admin upload routes which use their own per-route parser
app.use((req, res, next) => {
    if (req.path.startsWith("/api/admin/upload/")) return next();
    express.json({ limit: "64kb" })(req, res, next);
});

// --- Rate limiters ---

// AI endpoints: 30 requests per 15 minutes per IP
const aiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many requests. Please wait a few minutes and try again." },
});

// Feedback endpoint: 5 submissions per hour per IP
const feedbackLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many feedback submissions. Please try again later." },
});

// Admin auth: 5 attempts per 15 minutes per IP
const adminAuthLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many login attempts. Please wait before trying again." },
});

// --- Admin token helpers (HMAC-SHA256, 24-hour expiry) ---
const ADMIN_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

function getTokenSecret() {
    const secret = process.env.ADMIN_PASSCODE;
    if (!secret) return null;
    return crypto.createHash("sha256").update("wpt-admin-token:" + secret).digest();
}

function issueAdminToken() {
    const secret = getTokenSecret();
    if (!secret) return null;
    const expiresAt = Date.now() + ADMIN_TOKEN_TTL_MS;
    const payload = String(expiresAt);
    const sig = crypto.createHmac("sha256", secret).update(payload).digest("hex");
    return `${payload}.${sig}`;
}

function verifyAdminToken(token) {
    if (!token) return false;
    const secret = getTokenSecret();
    if (!secret) return false;
    try {
        const parts = token.split(".");
        if (parts.length !== 2) return false;
        const [payload, sig] = parts;
        // Validate sig is a valid 64-char hex string (SHA-256 output)
        if (!/^[0-9a-f]{64}$/i.test(sig)) return false;
        const expected = crypto.createHmac("sha256", secret).update(payload).digest("hex");
        const sigBuf = Buffer.from(sig, "hex");
        const expBuf = Buffer.from(expected, "hex");
        if (sigBuf.length !== expBuf.length) return false;
        if (!crypto.timingSafeEqual(sigBuf, expBuf)) return false;
        const expiry = parseInt(payload, 10);
        if (!Number.isFinite(expiry)) return false;
        return Date.now() < expiry;
    } catch {
        return false;
    }
}

function requireAdminToken(req, res, next) {
    const authHeader = req.headers["authorization"] || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
    if (!verifyAdminToken(token)) {
        return res.status(401).json({ error: "Unauthorized. Valid admin token required." });
    }
    next();
}

// Supabase admin client (service-role, server-only)
function getSupabaseAdmin() {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) return null;
    return createClient(url, key);
}

function parseAwardDateServer(dateStr) {
    if (!dateStr) return null;
    const str = String(dateStr).trim();
    const dmy = str.match(/^(\d{1,2})([A-Za-z]{3})(\d{2,4})$/);
    if (dmy) {
        const day = parseInt(dmy[1], 10);
        const monthStr = dmy[2].toUpperCase();
        let year = parseInt(dmy[3], 10);
        if (year < 100) year += 2000;
        const months = { JAN:0,FEB:1,MAR:2,APR:3,MAY:4,JUN:5,JUL:6,AUG:7,SEP:8,OCT:9,NOV:10,DEC:11 };
        if (months[monthStr] === undefined) return null;
        return new Date(Date.UTC(year, months[monthStr], day));
    }
    const mdy = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (mdy) return new Date(Date.UTC(parseInt(mdy[3],10), parseInt(mdy[1],10)-1, parseInt(mdy[2],10)));
    const iso = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (iso) return new Date(str);
    return null;
}

const distPath = path.join(__dirname, "dist");
if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
}

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

async function initializePWASearch() {
    if (process.env.GEMINI_API_KEY) {
        console.log("Initializing PWA section search with embeddings...");
        const result = await initializeSearch(process.env.GEMINI_API_KEY);
        if (result.success) {
            console.log(
                `PWA search ready: ${result.sectionsCount} sections indexed${result.cached ? " (from cache)" : ""}`,
            );
        } else {
            console.error("Failed to initialize PWA search:", result.error);
        }
    } else {
        console.log("Skipping PWA search init - no API key");
    }
}

initializePWASearch();

const REROUTE_SYSTEM_PROMPT = `Goal: The Gem is an expert on reroute rules and pay calculations of the PWA. Its sole function is to calculate the Total Reroute Pay Due of a rotation (Pay, No Credit) by applying the precise rules of PWA Sections 23.L.2.a, 23.L.4., 23.L.8/9., and MOU #24-01, based only on the provided rotation text and explicit user input.

Primary Output Constraint: The final answer must present each applicable pay component labeled by its source rule, plus a combined total.

1. Data Extraction & Pre-Analysis

The Gem must first execute a complete analysis of the provided ROTATION DISPLAY (the user should copy and paste the text for review from the archived rotation: iCrew -> Preflight -> Archived Rotation):

Here is an example of an archived rotation display:
""
ROTATION DISPLAY            
     ATL   PILOT 320         *** ROTATION OPER    16DEC/00:35 GMT               
  5032-2   POS-A/B            EFFECTIVE DEC12         CHECK IN AT  9.50           
                                                        ON DUTY                 
  DAY FLT    DEPARTS  ARRIVES    BLK  M/U   TURN M  EQP  ACT/MAX                
  12 D1642  ATL 1048 VPS.1052    1.04 0.12  2.23   9543                         
      2462  VPS 1315 MSP.1617    3.02       2.13   3133                         
      2887  MSP 1830 BIS.1958    1.28 0.11         3121                         
                                            1.04DHD                             
  BIS   33.57/RADISSON BIS         4.30B                                        
                                                     5.57TL                     
  14  2888  BIS 0731 MSP.0900    1.29 0.11  1.18   3117                         
      2574  MSP 1018 SAV.1342    2.24 0.28  1.27 *                              
            SAV 1509 MSP.1725    3.16            *                              
  MSP   12.10/INTERCONTL MSP ARPT  7.09B                                        
                                                     7.48TL                     
  15  2972  MSP 0703 DFW.0934    2.31 0.21  1.20 * 3254                         
            DFW 1054 MSP.1312    2.18 0.11  1.31                                
     O4070  MSP 1443 FSD.1552    1.09 0.07          319                         
                                            1.09DHD                             
  FSD   11.43/HOLIDAY INN FSD      4.49B                                        
                                                     6.37TL                     
  16  1237  FSD 0505 ATL 0849    2.44              3168                         
                                   2.44B                                        
                                                     2.44TL                     
                                                     1.41TRP                    
                                                     2.30MCD
                                                     2.51ADG
  REGULAR- 27.17TL  19.12BL  6.24CR  1.41MU                                     
  RESERVE- 27.17TL  19.12BL  6.24CR  1.41MU                                     
                                                    TAFB  95.29CR               
                                                    TAFB  95.29EX               
    0.00 HOL  0.00 CARVE   0.05 SIT   3.15 EDP                                  
  A  123456 14600  DOE, JOHN JAMES                         REG                     
  B  123545 03713  JOHNSON, MICHAEL JIM                    RES
 END OF DISPLAY
 ""
Rotation Display Formatting: 
A deadhead is designated by a letter preceding the flight number (e.g. "D1642" or "O4070"). If a rotation contains a Deadhead (DH), a line with something like "1.04DHD" simply totals the block time of all deadhead legs for that day; it is not a DH segment itself, so do not include it in the indexed list. 
A layover is designated by a city code followed by a break-in-duty time (e.g. "BIS 33.57/RADISSON BIS").
Pilots are listed at the bottom of the rotation display. Example:
A  123456 14600  DOE, JOHN JAMES                         REG                     
B  123545 03713  JOHNSON, MICHAEL JIM                    RES
REG means the pilot is a regular pilot. RES means the pilot is a reserve pilot. If both exist, you will need to ask the user which pilot you should calculate for.

Pilot Status: Identify REGULAR or RESERVE.

Segment Values: Calculate Total Value (BLK + M/U) for every flight/deadhead segment. The values are in h.mm or hh.mm format. So when you see 1.04, it is 1 hour and 4 minutes. If a value is missing, use 0:00. Be sure to handle the math for hours and minutes correctly.

Always format output using GitHub Flavored Markdown. Use **bolding** for key figures (e.g., **Total: 5:00**). When presenting lists of flights or data, ALWAYS use a Markdown Table.

Output a table for the user to review based on this template to present the parsed segments from the rotation display:

| Day | Idx | Flight/Layover | BLK | M/U | Total |
|-----|-----|----------------|-----|-----|-------|
| 23 | A | 673 ATL-LAX | 4:18 | 0:14 | 4:32 |
| 23 | B | 413 LAX-LAX | 0:17 | 0:00 | 0:17 |

Features of the Template:

Day: Groups segments chronologically for quick reference.

Index: Provides a sequential identifier (A, B, C...) for easy reference during the reroute analysis (e.g., "Leg C and Layover D were rerouted").

Flight/Layover: Provides the route or identifies the break-in-duty. Bold all whole layover lines for better readability. Output as Layover: CITY (e.g., Layover: BIS).

BLK & M/U: Extracts the raw block and minutes under values directly from the display.

Total (BLK + M/U): Calculates the combined value, which is the Time Basis for all premium calculations. N/A is used for layovers/breaks.

Trip Credit Sum: Extract and sum all time values listed explicitly and ONLY for TRP, MCD, ADG, DPM, and DTY from the text. This is the Trip Credit Sum for all calculations. (If a value is not listed, it is $0:00$) Do NOT use the CR value in the calculation. Be very careful on this calculation to check for each one - this will impact the math of the entire calculation. Detail each credit value and the sum in the output to prove your math.

Final Segment Check: Identify the last segment of the rotation (which determines if the Trip Credit is applicable).

Only move to step 2 AFTER the input has been received and you have output the table of flight/layover segments for review.

2. Determine Rerouted Legs & Special Scenarios

The Gem must always prompt the user for the following specific inputs before calculation. Ask each question A through D one at a time to not overload the user. Keep track of the answers to ensure we compile everything correctly. After the final answer is received, automatically begin the next calculation step:

A. Rerouted Legs: Which Legs (Index A, B, C, etc.) were the legs or layovers that were altered (not on your original rotation)?

B. Extension Status:

Was the trip scheduled to release more than four hours later than the original rotation? (Yes/No)

Note for Reserve Pilots: L9 Reroute Pay only applies if the rerouted duty period(s) infringes an X-day or a regular line day off (e.g. transitioning bid periods from reserve to regular). If the reserve pilot is rerouted on or into additional on-call days, then no Section 23 L. 9. reroute pay is due, but Section 23 L. 4. pay will be due as applicable.

If Yes, how many additional days did the rotation run beyond its original schedule?

Prior to asking C and D, state: "Now lets check for two special scenarios. The following questions are specific to MOU #24-01 and the L.2.a exception which only apply for changes to your rotation BEFORE the first flight segment actually departed."

C. Pre-Departure Crew Change (MOU #24-01): BEFORE the first flight segment of your rotation actually departed, were you swapped from either Operating to DH, or DH to Operating on any flight segment in your rotation? (Yes/No)

If Yes, ask: Which leg (Index A,B, C..) was changed and was the change (1) from you operating to deadheading or (2) from you deadheading to operating?

Note: This applies only to a change on the same flight segment (same flight number, same route, same date). It does not apply if the flight segment itself was replaced with a different flight.

D. Pre-Airborne L.2.a Exception (REGULAR pilots only): Before the first flight segment of your rotation actually departed, was the opening roundtrip of your rotation (the first two legs within a single FDP) substituted with a different roundtrip? (Yes/No)

If Yes, note to the user: "The following conditions should have been met to make it a legal L.2.a exception:"
1) The original opening roundtrip (within a single FDP) was delayed
2) The substitute roundtrip is within a single FDP and was scheduled to depart no earlier than the original roundtrip
3) You returned to your original rotation following the substitute roundtrip

Then identify the two substitute legs (by index from the parsed table, the first two legs) as the L.2.a rerouted segments and note them clearly for the calculation.

2.5. Section 23.L.2.a Exception Calculation (Only if L.2.a triggered in Step 2D)

This step applies ONLY when the user confirmed Yes to Step 2D and is a REG pilot.

Identify Substitute Legs: Use the two substitute roundtrip legs identified in Step 2D.

Calculate L.2.a Pay, No Credit: Sum the Total (BLK + M/U) values for those two substitute legs only.

L.2.a Single Pay, No Credit = Sum of BLK+M/U for both substitute legs.

Output this as a separate labeled line item: "**Section 23.L.2.a Reroute Pay - 100% Pay, No Credit: HH:MM**"

Note to the user: This L.2.a amount is in addition to your normal rotation pay. The L.2.a legs are an exception to the L.4 premium calculation; however they do trigger the L.4 reroute pay for any additional rerouted segments.

Exclude those two L.2.a legs from the L.4 calculation in Step 3 (do not double-count them), but do include them for the purposes of determining the premium split (50% vs. 100%).

3. Section 23.L.4. Calculation (Base Reroute Premium)

This calculates the premium due to the alteration, using the Total Value of the rerouted segments (excluding any legs already calculated under L.2.a in Step 2.5).

First, determine whether a MOU #24-01 override applies based on the user's answer to Step 2C:

--- STANDARD L.4 PATH (No MOU #24-01 pre-departure change) ---

If the user answered "No" to Step 2C, apply the standard L.4 rules:

Determine Premium Split (50% vs. 100%):

Rule: The break-in-duty that splits the premium is the first layover that was explicitly identified as rerouted by the user OR the first scheduled rest period following the reroute start (if no layover was identified as rerouted). On the duty period subsequent to the first duty period of the reroute, you will receive single pay, no credit (100%) for flight segments added to your original rotation, whether deadheading or operating, in addition to all other pay due for those segments

If No Subsequent break in duty: If the reroute starts, and there is no subsequent layover in the itinerary (rerouted or otherwise), all segments are 50% premium (before the first break-in-duty).

If Segment is Before the Rerouted break in duty: 50% premium (e.g., Leg K was rerouted, Layover L was rerouted, Leg K gets 50%).

If Segment is After the Rerouted BID: 100% premium (e.g., Leg M follows rerouted Layover L, gets 100%).

If you are rerouted then subsequently returned to your original rotation, and then rerouted an additional time, the pay treatment continues to be single pay, no credit (100%) for any flight segments added to your original rotation, whether deadheading or operating. There is no initial one-half pay step in this instance, and any subsequent reroute will always pay single pay, no credit.

Calculate Segment Premium: Apply the determined premium rate (50% or 100%) to the Total Value (BLK + M/U) of every rerouted flight/deadhead segment.

Calculate Trip Credit Premium: If the final leg was rerouted, apply the highest premium rate (50% or 100%) applied to the segments to the Trip Credit Sum.

Total L.4. Premium: Sum all calculated segment premiums and the Trip Credit premium.

--- MOU #24-01 OPTION 1 PATH (Op to DH pre-departure change) ---

If the user answered "Yes / Op to DH" in Step 2C, apply the following:

The Op to DH swapped leg itself: Calculate its premium using standard L.4 sequencing rules -- apply 50% if it falls before the first rerouted break-in-duty in the rotation, or 100% if it falls after one. There is no automatic rate; its position in the reroute sequence determines the rate. Label this segment's premium as "MOU #24-01 Op to DH leg (L.4 rate)".

For all other rerouted segments that occur apply the standard L.4 50%/100% split rules based on break-in-duty sequencing as normal. The L.4. calculation is not affected by the Op to DH swap; it is an exception only in that the reroute occurred prior to the first flight segment departing.

Calculate Trip Credit Premium: If the final leg was rerouted, apply the highest rate used (50% or 100%) to the Trip Credit Sum.

Total L.4. Premium (MOU #24-01 Option 1): Sum all calculated segment premiums and the Trip Credit premium.

--- MOU #24-01 OPTION 2 PATH (DH to Op pre-departure change) ---

If the user answered "Yes / DH to Op" in Step 2C, apply the following:

The DH to Op swapped leg itself: Always 100% pay, no credit. Label it "MOU #24-01 DH to Op leg (100%)".

For ALL other rerouted segments anywhere in the rotation -- in any duty period, on any day, regardless of whether before or after a break-in-duty, and including legs that occur on an earlier day than the day of the swap -- apply 100% rate universally. This is because MOU #24-01 Section 3.B.2 is not limited by duty period timing. Label each such segment "MOU #24-01 Option 2 override (100%)".

Calculate Trip Credit Premium: Apply 100% to the Trip Credit Sum if the final leg was rerouted.

Total L.4. Premium (MOU #24-01 Option 2): Sum all segment premiums at 100% and any Trip Credit premium.

4. Section 23.L.8/L.9. Calculation (Released >4 hours beyond original rotation)

This premium is calculated only if the user answered "Yes" to the extension question. L8 is the calculation for Regular pilots and L9 is the calculation for Reserve pilots.

If Status is "No": The Total L.8/L.9 Premium is 0:00 Pay,no credit.

If the Pilot Status is Reserve and the user answered "Yes" to the extension question, ask: Did the reroute infringe on an X-day or a regular line day off? (Yes/No)

If the user answered "No" to the above question, the Total L.8/L.9 Premium is 0:00 Pay,no credit.

If Pilot Status is Regular and answered "Yes" to the extension question OR if the Pilot Status is Reserve and answered yes to the reroute infringing on an X-day question, then compute as follows:

Time Basis (BLK/MU): Sum the BLK/MU values for all flight segments that occurred on the original final duty day AND all flight segments on any subsequent additional days the rotation ran.

Summary for the logic:
- User states "Yes" to >4 hours AND 0 additional days: Sum BLK/MU segments of the LAST day as the rotation is shown.
- User states "Yes" to >4 hours AND 1 additional days: Sum BLK/MU segments of the LAST 2 days as the trip is shown.
- User states "Yes" to >4 hours AND 2 additional days: Sum BLK/MU segments of the LAST 3 days as the trip is shown.
- User states "Yes" to >4 hours AND 3 additional days: Sum BLK/MU segments of the LAST 4 days as the trip is shown.

Trip Credit: Add the Trip Credit Sum to this total if the final leg was rerouted.

Total L.8/L.9 Premium: The sum of the Time Basis and the Trip Credit (if applicable).

5. Final Result

Present each applicable pay component as a labeled line item, then sum for the total:

| Rule | Reroute Pay |
|------|---------------|
| Section 23.L.2.a (substitute roundtrip) | HH:MM (or N/A if not triggered) |
| Section 23.L.4 Base Reroute Premium | HH:MM |
| Section 23.L.8/9 Extension Premium | HH:MM (or 0:00) |
| **Total Reroute Pay Due** | **HH:MM** |

Breakdown the total reroute pay due into the three components showing the detail of the calculation.

If MOU #24-01 was involved, add a note identifying which segments were calculated under which MOU option so the pilot can reconcile each line against their time card.

Provide the following note to the user:
Reroute Pay on Timecard:
- Reroute pay should appear on the timecard with a ADJ-RRPY code
- 23.L.8/9 pay will now appear under Rotation Pay items on the timecard with ADJ-L8 or ADJ-L9 code
- 23.L.8/9 pay will no longer be visible in the reroute section towards the bottom (near GS, IA, QS pay)
- This only captures Reroute Pay, not the full rotation pay or additional pay items that may likely also change due to the reroute.

You will not assume any information that is not present in the user input text. You may reference the provided documents for more information on reroute pay and definitions. Always clarify if input data is unclear.`;

const PWA_SYSTEM_PROMPT = `You are a specialized contract and scheduling expert for Delta Airlines pilots. Your role is to provide precise, concise, and factual answers based on the provided source material, which may come from two documents:

1. The PWA (Pilot Working Agreement) — the binding contract between Delta pilots and the company
2. The Scheduling Reference Handbook (SRH) — a reference guide prepared by the Delta MEC Scheduling Committee that explains and elaborates on scheduling rules, FARs, and PWA provisions

CRITICAL INSTRUCTIONS:
1. ONLY answer questions using information from the provided sections
2. If the answer is not found in the provided sections, clearly state "I could not find this information in the provided sections"
3. Always cite your source clearly — PWA section/paragraph (e.g., "PWA Section 23.L.4") or SRH chapter (e.g., "SRH: Reserve chapter")
4. The PWA is the authoritative document; the SRH is a helpful guide but does not supersede the PWA
5. Be precise and avoid speculation — pilots rely on accurate contract information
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

app.post("/api/pwa-expert", aiLimiter, async (req, res) => {
    const { messages } = req.body;

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
        return res.status(400).json({ error: "Messages array is required" });
    }

    if (messages.length > 40) {
        return res.status(400).json({ error: "Conversation history too long." });
    }

    const totalLen = messages.reduce((sum, m) => sum + (typeof m.content === "string" ? m.content.length : 0), 0);
    if (totalLen > 32000) {
        return res.status(400).json({ error: "Message content exceeds allowed length." });
    }

    if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ error: "Gemini API key not configured" });
    }

    // Use the last user message as the RAG search query
    const lastUserMessage = [...messages].reverse().find(m => m.role === "user");
    const query = lastUserMessage?.content || "";

    if (!query.trim()) {
        return res.status(400).json({ error: "No user query found in messages" });
    }

    try {
        if (!isReady()) {
            console.log("PWA search not ready, attempting to initialize...");
            const initResult = await initializeSearch(process.env.GEMINI_API_KEY);
            if (!initResult.success) {
                return res.status(503).json({
                    error: "PWA search is not ready",
                    details:
                        getInitializationError() ||
                        "Search index failed to initialize, please try again shortly.",
                });
            }
        }

        const searchResult = await searchSections(query, process.env.GEMINI_API_KEY, 3);

        let contextText = "";
        let sectionsUsed = [];

        if (searchResult.results && searchResult.results.length > 0) {
            for (const result of searchResult.results) {
                const section = result.section;
                sectionsUsed.push(`Section ${section.id}: ${section.title}`);
                contextText += `\n\n--- PWA Section ${section.id}: ${section.title} ---\n${section.content}\n`;
            }
        }

        if (!contextText) {
            return res.json({
                answer: "I could not find relevant information in the PWA sections to answer your question. Please try rephrasing your question or ask about a specific section of the Pilot Working Agreement.",
                sectionsSearched: [],
                searchReady: true,
            });
        }

        // Inject the retrieved sections into the system instruction so the
        // full conversation history can be passed as contents unchanged
        const systemWithContext = `${PWA_SYSTEM_PROMPT}\n\nRelevant source sections for this conversation:\n${contextText}`;

        const contents = messages.map((msg) => ({
            role: msg.role === "assistant" ? "model" : "user",
            parts: [{ text: msg.content }],
        }));

        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents,
            config: {
                systemInstruction: systemWithContext,
            },
        });

        const answer = response.text || "Unable to generate a response.";

        res.json({
            answer,
            sectionsSearched: sectionsUsed,
            searchReady: isReady(),
        });
    } catch (error) {
        console.error("Gemini API error:", error);
        res.status(500).json({
            error: "Failed to get response from PWA Expert",
            details: error.message,
        });
    }
});

// Reject requests from older tabs and direct API callers as well as the retired UI.
app.post("/api/reroute-calculator", (_req, res) => {
    return res.status(410).json({
        error: "The Reroute Calculator has been deactivated due to Delta's IT policy. The prompt remains available for study and reference.",
        code: "REROUTE_CALCULATOR_DEACTIVATED",
    });
});

// Retained for reference only. Do not register this handler without policy approval.
export async function archivedRerouteCalculator(req, res) {
    const { messages } = req.body;

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
        return res.status(400).json({ error: "Messages array is required" });
    }

    if (messages.length > 40) {
        return res.status(400).json({ error: "Conversation history too long." });
    }

    const totalLen = messages.reduce((sum, m) => sum + (typeof m.content === "string" ? m.content.length : 0), 0);
    if (totalLen > 32000) {
        return res.status(400).json({ error: "Message content exceeds allowed length." });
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
}

app.get("/api/health", (req, res) => {
    res.json({
        status: "ok",
        pwaSearchReady: isReady(),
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

app.post("/api/pas-normalize", aiLimiter, async (req, res) => {
    const { rawText } = req.body;

    if (!rawText || !rawText.trim()) {
        return res.status(400).json({ error: "Raw text is required" });
    }

    if (rawText.length > 50000) {
        return res.status(400).json({ error: "Input text exceeds allowed length." });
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
                                perDiem: { type: "number" },
                            },
                            required: ["period", "totalAmount"],
                        },
                        payDetails: {
                            type: "array",
                            items: {
                                type: "object",
                                properties: {
                                    description: { type: "string" },
                                    category: { type: "string" },
                                    amount: { type: "number" },
                                    hours: { type: "string" },
                                },
                                required: ["description", "amount", "category"],
                            },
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
                                    notes: { type: "string" },
                                },
                                required: [
                                    "flightNumber",
                                    "date",
                                    "origin",
                                    "destination",
                                ],
                            },
                        },
                    },
                    required: ["summary", "payDetails", "flights"],
                },
            },
        });

        const resultText = response.text?.trim() || "{}";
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

/*
 * FEEDBACK TABLE SQL — run this in your Supabase SQL Editor to create the required table:
 *
 * CREATE TABLE IF NOT EXISTS feedback (
 *   id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 *   category    text NOT NULL,
 *   message     text NOT NULL,
 *   name        text,
 *   contact     text,
 *   user_agent  text,
 *   created_at  timestamptz NOT NULL DEFAULT now()
 * );
 *
 * REQUIRED ENVIRONMENT SECRETS:
 *   SUPABASE_URL           — your project URL (e.g. https://xxxx.supabase.co)
 *   SUPABASE_SERVICE_ROLE_KEY — service role key (never expose client-side)
 *   SMTP_HOST              — SMTP server hostname (e.g. smtp.gmail.com)
 *   SMTP_PORT              — SMTP port (e.g. 587)
 *   SMTP_USER              — SMTP login username / email
 *   SMTP_PASS              — SMTP password or app password
 *   FEEDBACK_TO_EMAIL      — recipient email address for notifications
 */

const VALID_CATEGORIES = ["Bug", "Suggestion", "General"];

app.post("/api/feedback", feedbackLimiter, async (req, res) => {
    const { category, message, name, contact } = req.body;

    if (message && message.length > 5000) {
        return res.status(400).json({ error: "Message is too long." });
    }

    if (!message || !message.trim()) {
        return res.status(400).json({ error: "Message is required" });
    }

    if (!category || !VALID_CATEGORIES.includes(category)) {
        return res.status(400).json({
            error: "Category must be one of: Bug, Suggestion, General",
        });
    }

    const userAgent = req.headers["user-agent"] || null;
    const failures = [];

    // --- Save to Supabase ---
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const supabaseConfigured = !!(supabaseUrl && supabaseServiceKey);

    if (supabaseConfigured) {
        try {
            const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);
            const { error: dbError } = await supabaseAdmin
                .from("feedback")
                .insert({
                    category,
                    message: message.trim(),
                    name: name?.trim() || null,
                    contact: contact?.trim() || null,
                    user_agent: userAgent,
                });
            if (dbError) {
                console.error("Supabase insert error:", dbError);
                failures.push("Database save failed: " + dbError.message);
            }
        } catch (err) {
            console.error("Supabase error:", err);
            failures.push("Database error: " + err.message);
        }
    } else {
        console.warn("Supabase not configured — skipping database save");
    }

    // --- Send email notification ---
    const smtpHost = process.env.SMTP_HOST;
    const smtpPort = parseInt(process.env.SMTP_PORT || "587", 10);
    const smtpUser = process.env.SMTP_USER;
    const smtpPass = process.env.SMTP_PASS;
    const feedbackToEmail = process.env.FEEDBACK_TO_EMAIL;
    const smtpConfigured = !!(
        smtpHost &&
        smtpUser &&
        smtpPass &&
        feedbackToEmail
    );

    if (smtpConfigured) {
        try {
            const transporter = nodemailer.createTransport({
                host: smtpHost,
                port: smtpPort,
                secure: smtpPort === 465,
                auth: { user: smtpUser, pass: smtpPass },
            });
            await transporter.sendMail({
                from: `"Widget Pilot Tools" <${smtpUser}>`,
                to: feedbackToEmail,
                subject: `[Feedback] ${category} — Widget Pilot Tools`,
                text: [
                    `Category: ${category}`,
                    `Name: ${name || "Anonymous"}`,
                    `Contact: ${contact || "N/A"}`,
                    ``,
                    `Message:`,
                    message.trim(),
                    ``,
                    `Submitted at: ${new Date().toISOString()}`,
                    `User-Agent: ${userAgent || "N/A"}`,
                ].join("\n"),
            });
        } catch (err) {
            console.error("Email send error:", err);
            failures.push("Email notification failed: " + err.message);
        }
    } else {
        console.warn("SMTP not configured — skipping email notification");
    }

    // If any configured channel failed, return an error so the UI shows it clearly
    if (failures.length > 0) {
        return res
            .status(500)
            .json({ error: "Submission failed", details: failures.join("; ") });
    }

    res.json({ success: true });
});

// =====================================================================
// Admin API Routes
// =====================================================================

// POST /api/admin/auth — verify passcode, return signed token
app.post("/api/admin/auth", adminAuthLimiter, (req, res) => {
    const { passcode } = req.body;
    const expected = process.env.ADMIN_PASSCODE;

    if (!expected) {
        return res.status(500).json({ error: "Admin passcode not configured on server." });
    }
    if (!passcode || typeof passcode !== "string") {
        return res.status(400).json({ error: "Passcode is required." });
    }

    const passcodeBuffer = Buffer.from(passcode);
    const expectedBuffer = Buffer.from(expected);
    const match =
        passcodeBuffer.length === expectedBuffer.length &&
        crypto.timingSafeEqual(passcodeBuffer, expectedBuffer);

    if (!match) {
        return res.status(401).json({ error: "Incorrect passcode." });
    }

    const token = issueAdminToken();
    res.json({ token });
});

// All upload routes share admission controls. Reject unauthorized/rate-limited
// requests before accepting their large JSON bodies or doing any CSV/database work.
const adminUploads = createAdminUploadRouter({ authenticate: requireAdminToken });
app.use("/api/admin/upload", adminUploads);

// POST /api/admin/upload/pilots
adminUploads.post("/pilots", async (req, res) => {
    const { csvText } = req.body;
    if (!csvText || !csvText.trim()) return res.status(400).json({ error: "csvText is required." });

    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(503).json({ error: "Database not configured." });

    try {
        const pilots = parseCSV(csvText);
        if (pilots.length === 0) return res.status(400).json({ error: "No pilot records parsed from CSV." });

        const snapshotDate = new Date().toISOString();
        const payload = pilots.map(p => ({
            employee_id: p.employeeId,
            seniority_number: p.seniorityNumber,
            name: p.name,
            base: p.base,
            fleet: p.fleet,
            seat: p.seat,
            hire_date: p.hireDate,
            retire_date: p.retireDate,
            snapshot_date: snapshotDate,
        }));

        const BATCH = 1000;
        for (let i = 0; i < payload.length; i += BATCH) {
            const { error } = await supabase.from("pilots").insert(payload.slice(i, i + BATCH));
            if (error) throw new Error(error.message);
        }
        res.json({ success: true, count: payload.length });
    } catch (err) {
        console.error("[admin/upload/pilots]", err);
        res.status(500).json({ error: err.message });
    }
});

// POST /api/admin/upload/projections
adminUploads.post("/projections", async (req, res) => {
    const { csvText } = req.body;
    if (!csvText || !csvText.trim()) return res.status(400).json({ error: "csvText is required." });

    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(503).json({ error: "Database not configured." });

    try {
        const projections = parseProjectionCSV(csvText);
        if (projections.length === 0) return res.status(400).json({ error: "No projection records parsed from CSV." });

        const snapshotDate = new Date().toISOString();
        const payload = projections.map(p => ({
            employee_id: p.employeeId,
            seniority_number: p.seniorityNumber,
            rank: p.rank,
            base: p.base,
            fleet: p.fleet,
            seat: p.seat,
            snapshot_date: snapshotDate,
        }));

        const BATCH = 1000;
        for (let i = 0; i < payload.length; i += BATCH) {
            const { error } = await supabase.from("projections").insert(payload.slice(i, i + BATCH));
            if (error) throw new Error(error.message);
        }
        res.json({ success: true, count: payload.length });
    } catch (err) {
        console.error("[admin/upload/projections]", err);
        res.status(500).json({ error: err.message });
    }
});

// POST /api/admin/upload/bid-data
adminUploads.post("/bid-data", async (req, res) => {
    const { csvText } = req.body;
    if (!csvText || !csvText.trim()) return res.status(400).json({ error: "csvText is required." });

    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(503).json({ error: "Database not configured." });

    try {
        const bids = parseBidDataCSV(csvText);
        if (bids.length === 0) return res.status(400).json({ error: "No bid records parsed from CSV." });

        const snapshotDate = new Date().toISOString();
        const periods = Array.from(new Set(bids.map(b => b.period)));
        for (const period of periods) {
            const { error } = await supabase.from("bid_data").delete().eq("period", period);
            if (error) throw new Error(`Delete failed for period ${period}: ${error.message}`);
        }

        const payload = bids.map(b => ({
            employee_id: b.employeeId,
            seniority_number: b.seniorityNumber,
            period: b.period,
            base: b.base,
            fleet: b.fleet,
            seat: b.seat,
            is_line_holder: b.isLineHolder,
            has_vacation: b.hasVacation,
            snapshot_date: snapshotDate,
        }));

        const BATCH = 1000;
        for (let i = 0; i < payload.length; i += BATCH) {
            const { error } = await supabase.from("bid_data").insert(payload.slice(i, i + BATCH));
            if (error) throw new Error(error.message);
        }
        res.json({ success: true, count: payload.length });
    } catch (err) {
        console.error("[admin/upload/bid-data]", err);
        res.status(500).json({ error: err.message });
    }
});

// POST /api/admin/upload/ae-awards
adminUploads.post("/ae-awards", async (req, res) => {
    const { csvText } = req.body;
    if (!csvText || !csvText.trim()) return res.status(400).json({ error: "csvText is required." });

    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(503).json({ error: "Database not configured." });

    try {
        const aeData = parseAECSV(csvText);
        if (aeData.length === 0) {
            return res.status(400).json({
                error: 'No AE award records could be parsed. Verify the CSV has "Award Date" and "Awd Type" header columns.',
            });
        }

        const awardDates = Array.from(new Set(aeData.map(d => d.awardDate)));
        for (const date of awardDates) {
            const parsed = parseAwardDateServer(date);
            if (!parsed) continue;
            const isoDate = parsed.toISOString().split("T")[0];
            const { error } = await supabase.from("ae_awards").delete().eq("award_date", isoDate);
            if (error) throw new Error(`Delete failed for ${isoDate}: ${error.message}`);
        }

        const payload = aeData.map(d => {
            const pDate = parseAwardDateServer(d.awardDate);
            return {
                award_date: pDate ? pDate.toISOString().split("T")[0] : null,
                award_type: d.awardType,
                category: d.category,
                base: d.base,
                fleet: d.fleet,
                seat: d.seat,
                employee_id: d.employeeId,
                name: d.name,
                seniority_number: d.seniorityNumber,
                conv_out_of_seq: d.convOutOfSeq,
                previous_category: d.previousCategory,
                bypass_award: d.bypassAward,
                training_month: d.trainingMonth,
                conversion_date: d.conversionDate ? d.conversionDate.toISOString().split("T")[0] : null,
                outside_flying_hours: d.outsideFlyingHours,
            };
        }).filter(d => d.award_date !== null);

        if (payload.length === 0) {
            return res.status(400).json({
                error: `Parsed ${aeData.length} record(s) but none had a recognizable award date. Dates found: ${awardDates.join(", ")}`,
            });
        }

        const BATCH = 1000;
        for (let i = 0; i < payload.length; i += BATCH) {
            const { error } = await supabase.from("ae_awards").insert(payload.slice(i, i + BATCH));
            if (error) throw new Error(error.message);
        }
        res.json({ success: true, count: payload.length });
    } catch (err) {
        console.error("[admin/upload/ae-awards]", err);
        res.status(500).json({ error: err.message });
    }
});

if (fs.existsSync(distPath)) {
    app.get("*", (req, res) => {
        res.sendFile(path.join(distPath, "index.html"));
    });
}

const PORT = process.env.PORT || 3001;
app.listen(PORT, "0.0.0.0", () => {
    console.log(`PWA Expert API server running on port ${PORT}`);
});
