
import { GoogleGenAI, Type } from "@google/genai";
import { NormalizedStatement } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export const normalizeStatement = async (rawText: string): Promise<NormalizedStatement> => {
  const systemInstruction = `
    You are a data extraction specialist for Aviation Payroll. 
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
    - Keep "HH:MM" format for durations. If a duration is missing, use "0:00".
  `;

  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: `Please normalize this Pilot Activity Statement text:\n\n${rawText}`,
    config: {
      systemInstruction,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: {
            type: Type.OBJECT,
            properties: {
              period: { type: Type.STRING },
              totalAmount: { type: Type.NUMBER },
              totalPayHours: { type: Type.STRING },
              totalBlockHours: { type: Type.STRING },
              totalTAFB: { type: Type.STRING },
              perDiem: { type: Type.NUMBER }
            },
            required: ["period", "totalAmount"]
          },
          payDetails: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                description: { type: Type.STRING },
                category: { type: Type.STRING, description: "The exact text from the Notes column" },
                amount: { type: Type.NUMBER },
                hours: { type: Type.STRING }
              },
              required: ["description", "amount", "category"]
            },
          },
          flights: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                flightNumber: { type: Type.STRING },
                date: { type: Type.STRING, description: "MM/DD/YYYY format" },
                equip: { type: Type.STRING },
                origin: { type: Type.STRING },
                destination: { type: Type.STRING },
                blockTime: { type: Type.STRING },
                creditHours: { type: Type.STRING },
                notes: { type: Type.STRING }
              },
              required: ["flightNumber", "date", "origin", "destination"]
            }
          }
        },
        required: ["summary", "payDetails", "flights"]
      }
    },
  });

  return JSON.parse(response.text?.trim() || '{}') as NormalizedStatement;
};
