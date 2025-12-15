import { TripScenario, CalculationResult } from '../types';
import { SCENARIO_BUFFERS, BID_PERIODS_CONFIG } from '../constants';

const getBidPeriodDates = (year: number, config: typeof BID_PERIODS_CONFIG[0]) => {
  // Create dates. Note: Month is 0-indexed in JS Date
  const start = new Date(year, config.start.month, config.start.day, 0, 0, 0);
  const end = new Date(year, config.end.month, config.end.day, 23, 59, 59, 999);
  
  // Handle year rollover if needed (e.g. if start month > end month, though not applicable in this specific table)
  // However, specifically for the transition from Dec to Jan, we handle that in the loop below.
  return { start, end };
};

const getCurrentBidPeriod = (date: Date) => {
  const year = date.getFullYear();
  
  // Check current year periods
  for (let i = 0; i < BID_PERIODS_CONFIG.length; i++) {
    const period = BID_PERIODS_CONFIG[i];
    const { start, end } = getBidPeriodDates(year, period);
    if (date >= start && date <= end) {
      return { 
        name: period.name, 
        end, 
        index: i, 
        year 
      };
    }
  }

  // Edge case: Date might be in "February" period of previous year (Jan 31st of previous year)
  // or "January" period of next year.
  // For simplicity given the inputs are usually "now" or near future, we check adjacent years if strict check failed
  // but simpler logic:
  
  // Check Previous Year (for late Dec/Early Jan edge cases)
  const prevYear = year - 1;
  for (let i = 0; i < BID_PERIODS_CONFIG.length; i++) {
    const period = BID_PERIODS_CONFIG[i];
    const { start, end } = getBidPeriodDates(prevYear, period);
    if (date >= start && date <= end) {
        return { name: period.name, end, index: i, year: prevYear };
    }
  }

  // Default fallback (shouldn't happen with valid dates)
  return { name: 'Unknown', end: date, index: -1, year };
};

export const calculateBankedDays = (startTime: Date, endTime: Date) => {
  let bankedDays = 0;
  let nextBidPeriodName: string | null = null;
  
  const currentPeriod = getCurrentBidPeriod(startTime);
  
  // Check if endTime extends beyond the current bid period end
  if (endTime > currentPeriod.end) {
    const msInOverlap = endTime.getTime() - currentPeriod.end.getTime();
    
    // Rule: "Determine the number of WHOLE days interrupted, even if partially."
    // This effectively means Math.ceil(overlap / 24hrs)
    const hoursInOverlap = msInOverlap / (1000 * 60 * 60);
    bankedDays = Math.ceil(hoursInOverlap / 24);

    // Determine name of next period
    const nextIndex = (currentPeriod.index + 1) % 12;
    nextBidPeriodName = BID_PERIODS_CONFIG[nextIndex].name;
  }
  
  return { bankedDays, nextBidPeriodName };
};

export const calculateBackOnDuty = (
  releaseTime: string,
  scenario: TripScenario,
  interruptedDays: number,
  remainingDays: number
): CalculationResult => {
  const releaseDate = new Date(releaseTime);
  const bufferHours = SCENARIO_BUFFERS[scenario];
  
  // Calculate Start of X-Day (Rest) Period
  // Rule: Release Time + Buffer
  const restStartTime = new Date(releaseDate.getTime() + bufferHours * 60 * 60 * 1000);

  // Calculate Duration
  // Rule: 24 hours for each interrupted and remaining X-day
  const totalOffHours = (interruptedDays + remainingDays) * 24;

  // Calculate Back On Duty
  const backOnDutyTime = new Date(restStartTime.getTime() + totalOffHours * 60 * 60 * 1000);

  // --- Banked Days Calculation ---
  const { bankedDays, nextBidPeriodName } = calculateBankedDays(restStartTime, backOnDutyTime);
  
  const currentPeriod = getCurrentBidPeriod(restStartTime);

  return {
    releaseTime: releaseDate,
    bufferHours,
    restStartTime,
    totalOffHours,
    backOnDutyTime,
    interruptedDays,
    remainingDays,
    bankedDays,
    currentBidPeriodName: currentPeriod.name,
    nextBidPeriodName
  };
};

export const formatDate = (date: Date): string => {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
};

export const formatTime = (date: Date): string => {
  return new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
};

export const formatDateTime = (date: Date): string => {
  return `${formatDate(date)} at ${formatTime(date)}`;
};