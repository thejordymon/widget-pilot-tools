
import { GoogleGenAI, Type } from "@google/genai";
import { CSVRow, AnalysisResult } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export const analyzeCSVData = async (
  headers: string[],
  rows: CSVRow[],
  userPrompt: string
): Promise<AnalysisResult> => {
  // To avoid token limits with huge CSVs, we send the schema and a sample of data
  const sampleSize = 60;
  const sampleRows = rows.slice(0, sampleSize);
  
  const systemInstruction = `
    You are an expert Aviation Payroll and Flight Operations Analyst. 
    You are specialized in interpreting "Pilot Activity Statements" which contain flight logs, pay credits, block hours, and per diem.
    
    Your goal is to help pilots audit their pay, track their flying hours (Block and Credit), and identify trends in their schedule.
    
    Context:
    - Block Hours: Actual time the aircraft is moving.
    - Credit Hours: The time the pilot is paid for (includes rigs, minimums, etc).
    - Per Diem: Non-taxable expense reimbursement.
    - Deadhead: Travel as a passenger for work.
    
    When asked to extract or transform data, use the 'suggestedData' field to provide a clean CSV-ready JSON structure.
    Always prioritize accuracy in hour summations and pay calculations.
    
    Dataset Headers: ${headers.join(', ')}
    Sample Activity Data: ${JSON.stringify(sampleRows)}
    Total Activity Rows: ${rows.length}
  `;

  const response = await ai.models.generateContent({
    model: 'gemini-3-pro-preview',
    contents: userPrompt,
    config: {
      systemInstruction,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { 
            type: Type.STRING,
            description: "A professional summary of the pilot's activity and pay metrics."
          },
          keyInsights: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: "A list of bullet points highlighting specific flight trends, pay anomalies, or hour milestones."
          },
          suggestedData: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              description: "A structured data table if the user requested a specific report or extraction."
            }
          },
          suggestedHeaders: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: "Headers for the generated report table."
          }
        },
        required: ["summary", "keyInsights"]
      }
    },
  });

  const jsonResult = JSON.parse(response.text?.trim() || '{}');
  return jsonResult as AnalysisResult;
};
