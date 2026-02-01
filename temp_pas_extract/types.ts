
export interface FlightSegment {
  flightNumber: string;
  date: string;
  equip: string;
  origin: string;
  destination: string;
  departureTime: string;
  arrivalTime: string;
  blockTime: string;
  creditHours: string;
  notes?: string;
}

export interface PayDetail {
  description: string;
  category: string; // New field for broad grouping (e.g., "Flight Pay", "Per Diem")
  amount: number;
  hours?: string;
}

export interface PaySummary {
  period: string;
  totalAmount: number;
  totalPayHours: string;
  totalBlockHours: string;
  totalTAFB: string;
  perDiem: number;
  blockHoursByType: Record<string, string>;
}

export interface NormalizedStatement {
  summary: PaySummary;
  payDetails: PayDetail[];
  flights: FlightSegment[];
}

export interface CSVRow {
  [key: string]: string | number;
}

export interface CSVData {
  filename: string;
  headers: string[];
  rows: CSVRow[];
}

export interface AnalysisResult {
  summary: string;
  keyInsights: string[];
  suggestedData?: any[];
  suggestedHeaders?: string[];
}
