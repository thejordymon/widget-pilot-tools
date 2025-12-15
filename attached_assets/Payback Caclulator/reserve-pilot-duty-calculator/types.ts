export enum TripScenario {
  STANDARD = 'Standard (IA/GS/Reroute)',
  OCEAN_CROSSING = 'Ocean Crossing',
  LATE_OPS_CANCELLED = 'Late Ops / Cancelled IA/GS',
}

export interface CalculationResult {
  releaseTime: Date;
  bufferHours: number;
  restStartTime: Date;
  totalOffHours: number;
  backOnDutyTime: Date;
  interruptedDays: number;
  remainingDays: number;
  bankedDays: number;
  currentBidPeriodName: string;
  nextBidPeriodName: string | null;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: number;
}
