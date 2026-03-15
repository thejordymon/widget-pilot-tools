
import { Pilot, CategoryStats, ProjectionResult, HistogramBin, RetirementStats, ProjectedPilot, BidData, AEData } from '../types';

// Helper to parse "02JAN2026" format
const parseDate = (dateStr): Date | null => {
  if (!dateStr) return null;
  const match = dateStr.match(/^(\d{1,2})([A-Za-z]{3})(\d{2,4})$/);
  if (!match) {
      // Try M/D/YYYY format
      const parts = dateStr.split('/');
      if (parts.length === 3) {
          return new Date(parseInt(parts[2]), parseInt(parts[0]) - 1, parseInt(parts[1]));
      }
      return null;
  }
  
  const day = parseInt(match[1], 10);
  const monthStr = match[2].toUpperCase();
  let year = parseInt(match[3], 10);
  if (year < 100) year += 2000; // Handle 2-digit year
  
  const months = {
    JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5,
    JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11
  };
  
  return new Date(year, months[monthStr], day);
};

// Normalize Employee IDs (Preserve leading zeros, remove whitespace)
export const cleanId = (id) => {
  if (!id) return '';
  return id.trim();
};

export const parseAECSV = (csvText): AEData[] => {
  const lines = csvText.trim().split('\n');
  const aeData= [];
  let startIdx = -1;

  // Header: Award Date,Awd Type,Award Category,Employee Number,Name,Sen Nbr,Conv Out Of Seq,Previous Category,Byp Awd,Proj Training Month,Projected Conversion/Bypass Pay Protection Date,Outside Flying Hours Verification Required
  for(let i=0; i<lines.length; i++) {
     if (lines[i].toLowerCase().includes('award date') && lines[i].toLowerCase().includes('awd type')) {
       startIdx = i + 1;
       break;
     }
  }

  if (startIdx === -1) return [];

  for(let i=startIdx; i<lines.length; i++) {
     const line = lines[i].trim();
     if (!line) continue;
     
     // Robust CSV split that handles quoted fields and preserves empty columns
     // Split by comma only if we have an even number of quotes ahead (meaning we are outside quotes)
     const cols = line.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/).map(s => s.trim().replace(/^"|"$/g, ''));

     if (cols.length < 6) continue;

     // Parse Category "DTW-330-CA"
     const catParts = cols[2].split('-');
     const base = catParts[0] || '';
     const fleet = catParts[1] || '';
     const seatRaw = catParts[2] || '';
     // Map CA/FO to A/B if needed, or keep as is. The app uses A/B mostly.
     // Let's assume standard mapping: CA -> A, FO -> B
     let seat = seatRaw;
     if (seatRaw === 'CA') seat = 'A';
     if (seatRaw === 'FO') seat = 'B';

     // Parse Date: 13FEB26
     // Parse Conversion Date: 4/1/2026
     
     const awardDate = cols[0];
     // cols[9] is Proj Training Month
     // cols[10] is Projected Conversion/Bypass Pay Protection Date
     const conversionDate = parseDate(cols[10]);

     aeData.push({
       awardDate: awardDate,
       awardType: cols[1],
       category: cols[2],
       base,
       fleet,
       seat,
       employeeId: cleanId(cols[3]),
       name: cols[4],
       seniorityNumber: parseFloat(cols[5]), // Handle "69."
       convOutOfSeq: cols[6] === 'Y',
       previousCategory: cols[7],
       bypassAward: cols[8] === 'Y',
       trainingMonth: cols[9] || null, // Ensure empty string becomes null if preferred, or keep conversionDate: conversionDate,
       outsideFlyingHours: cols[11] === 'Y'
     });
  }
  return aeData;
};

export const parseCSV = (csvText): Pilot[] => {
  const lines = csvText.trim().split('\n');
  const pilots= [];
  
  // Skip header lines. Usually the actual data starts after the header row "SENIORITY_NBR,..."
  // We will look for the line starting with a number or the header definition
  let startIdx = 0;
  
  for(let i=0; i<lines.length; i++) {
    if (lines[i].includes('SENIORITY_NBR')) {
      startIdx = i + 1;
      break;
    }
  }

  for (let i = startIdx; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    
    // Handle CSV split with potential quotes (Name field often has "LAST, FIRST")
    // Simple regex for CSV parsing dealing with quotes
    const matches = line.match(/(".*?"|[^",\s]+)(?=\s*,|\s*$)/g);
    
    // Fallback split if regex fails or simple structure
    const cols = matches ? matches.map(s => s.replace(/^"|"$/g, '').replace(/,\s+/g, ', ')) : line.split(',');

    if (cols.length < 5) continue;

    // Mapping based on provided sample: 
    // SENIORITY_NBR, Emp_Nbr, Name, Category, Pilot_Hire_Date, Scheduled_Retire_Date
    // Index 0, 1, 2, 3, 4, 5
    
    const rawCat = cols[3] || "";
    
    // Parse Category: ATL320A -> Base: ATL, Fleet: 320, Seat: A
    // Assuming Standard 3 (Base) + 3 (Fleet) + 1 (Seat) format
    // But sometimes fleet might vary. Let's look at the last char for seat.
    const seatChar = rawCat.slice(-1);
    const seat = (seatChar === 'A' || seatChar === 'B') ? seatChar : 'B'; // Default to B if unknown
    
    // Base is typically first 3
    const base = rawCat.substring(0, 3);
    // Fleet is in between
    const fleet = rawCat.substring(3, rawCat.length - 1);

    pilots.push({
      seniorityNumber: parseInt(cols[0], 10),
      employeeId: cleanId(cols[1]),
      name: cols[2],
      category: rawCat,
      base,
      fleet,
      seat: seat | 'B',
      hireDate: parseDate(cols[4]),
      retireDate: parseDate(cols[5])
    });
  }

  return pilots;
};

export const parseProjectionCSV = (csvText): ProjectedPilot[] => {
  const lines = csvText.trim().split('\n');
  const pilots= [];
  let startIdx = -1;

  // Look for the specific header from the projection file structure
  // "seq,SNRTY_NBR,Emp_Nbr,Name,Base,Fleet,Pos,Instructor"
  for(let i=0; i<lines.length; i++) {
     if (lines[i].includes('SNRTY_NBR') && lines[i].includes('seq')) {
       startIdx = i + 1;
       break;
     }
  }

  if (startIdx === -1) return [];

  for(let i=startIdx; i<lines.length; i++) {
     const line = lines[i].trim();
     if (!line) continue;
     
     const matches = line.match(/(".*?"|[^",\s]+)(?=\s*,|\s*$)/g);
     const cols = matches ? matches.map(s => s.replace(/^"|"$/g, '').replace(/,\s+/g, ', ')) : line.split(',');

     // Columns:
     // seq (0), SNRTY_NBR (1), Emp_Nbr (2), Name (3), Base (4), Fleet (5), Pos (6), Instructor (7)
     if (cols.length < 7) continue;

     pilots.push({
       rank: parseInt(cols[0], 10),
       seniorityNumber: parseInt(cols[1], 10),
       employeeId: cleanId(cols[2]),
       base: cols[4],
       fleet: cols[5],
       seat: cols[6] | 'B'
     });
  }

  // CRITICAL STEP: Re-calculate seniority index
  // The projection file contains original seniority numbers which have gaps due to retirements.
  // We sort by the original number to maintain order, then re-index 1..N to show true future seniority.
  pilots.sort((a, b) => a.seniorityNumber - b.seniorityNumber);
  
  return pilots.map((p, index) => ({
    ...p,
    seniorityNumber: index + 1
  }));
};

export const parseBidDataCSV = (csvText): BidData[] => {
  const lines = csvText.trim().split('\n');
  const bidData= [];
  let startIdx = -1;

  // Header: Period,Category,Seniority,Employee Number,RES or LINE,Vacation Scheduled
  for(let i=0; i<lines.length; i++) {
     if (lines[i].toLowerCase().includes('res or line') && lines[i].toLowerCase().includes('vacation')) {
       startIdx = i + 1;
       break;
     }
  }

  if (startIdx === -1) return [];

  for(let i=startIdx; i<lines.length; i++) {
     const line = lines[i].trim();
     if (!line) continue;
     const cols = line.split(',');
     
     if (cols.length < 6) continue;

     // Parse Category "ATL-320-A"
     const catParts = cols[1].split('-');
     if (catParts.length < 3) continue;

     bidData.push({
       period: cols[0],
       base: catParts[0],
       fleet: catParts[1],
       seat: catParts[2] | 'B',
       seniorityNumber: parseInt(cols[2], 10),
       employeeId: cleanId(cols[3]),
       isLineHolder: cols[4].toUpperCase().includes('LINE'),
       hasVacation: cols[5].toUpperCase().includes('YES')
     });
  }
  return bidData;
};

export const getCategoryStats = (pilots, base, fleet, seat: 'A'|'B'): CategoryStats => {
  const subset = pilots.filter(p => p.base === base && p.fleet === fleet && p.seat === seat);
  
  if (subset.length === 0) {
    return { total: 0, captains: 0, firstOfficers: 0, juniorSeniority: 0, seniorSeniority: 0 };
  }

  const sorted = [...subset].sort((a, b) => a.seniorityNumber - b.seniorityNumber);

  return {
    total: subset.length,
    captains: seat === 'A' ? subset.length : 0,
    firstOfficers: seat === 'B' ? subset.length : 0,
    seniorSeniority: sorted[0].seniorityNumber,
    juniorSeniority: sorted[sorted.length - 1].seniorityNumber
  };
};

export const projectUpgrade = (
  allPilots: { base, fleet, seat, seniorityNumber: number }[], 
  mySeniority, 
  targetBase, 
  targetFleet, 
  targetSeat): ProjectionResult => {
  // Get all pilots currently in that category
  const categoryPilots = allPilots.filter(p => 
    p.base === targetBase && 
    p.fleet === targetFleet && 
    p.seat === targetSeat
  );

  // Add our pilot hypothetically to this list
  // Note: We don't need full Pilot object, just the seniority number to compare
  const seniorityList = categoryPilots.map(p => p.seniorityNumber);
  const juniorSeniorityInGroup = seniorityList.length > 0 ? Math.max(...seniorityList) : 0;
  
  // Where would I fit?
  // Count how many people have a lower (better) seniority number than me
  const betterThanMe = seniorityList.filter(num => num < mySeniority).length;
  
  const myRank = betterThanMe + 1;
  const totalInCat = seniorityList.length + 1; // +1 because we are adding ourselves
  
  return {
    rank: myRank,
    total: totalInCat,
    percentile: Math.round(((totalInCat - myRank) / totalInCat) * 100),
    listPosition: Math.round((myRank / totalInCat) * 100),
    isEligible: seniorityList.length === 0 ? true : mySeniority <= juniorSeniorityInGroup,
    juniorSeniorityInGroup,
    categoryExists: seniorityList.length > 0
  };
};

export const estimateHoldingDate = (
  currentSeniority,
  targetSeniority, // The seniority number I need to reach (e.g., the junior person in group)
  allPilots): Date | null => {
   if (currentSeniority <= targetSeniority) return new Date(); // Already holding

   // We assume that to hold the line, we need to advance to the seniority number 
   // currently held by the junior person in that category.
   // We advance by senior pilots retiring.
   
   const spotsToGain = currentSeniority - targetSeniority;

   // Get all retirements of people senior to me
   const seniorRetirements = allPilots
     .filter(p => p.seniorityNumber < currentSeniority && p.retireDate)
     .map(p => p.retireDate!)
     .sort((a, b) => a.getTime() - b.getTime());

   if (spotsToGain > seniorRetirements.length) return null; // Not enough projected retirements

   // The date is the date of the Nth retirement
   // Index is spotsToGain - 1 because array is 0-indexed.
   return seniorRetirements[spotsToGain - 1];
};

export const getUniqueValues = (pilots) => {
  const bases = Array.from(new Set(pilots.map(p => p.base))).sort();
  const fleets = Array.from(new Set(pilots.map(p => p.fleet))).sort();
  return { bases, fleets };
};

export const getSeniorityDistribution = (categoryPilots: { seniorityNumber: number }[], mySeniority, binSize= 250): HistogramBin[] => {
  if (categoryPilots.length === 0) return [];

  const seniorityList = categoryPilots.map(p => p.seniorityNumber);
  const minSen = Math.min(...seniorityList);
  const maxSen = Math.max(...seniorityList);

  // Determine chart range including the user. 
  // We floor/ceil to nearest binSize to ensure neat buckets
  const effectiveMin = Math.min(minSen, mySeniority);
  const effectiveMax = Math.max(maxSen, mySeniority);

  const startBin = Math.floor(effectiveMin / binSize) * binSize;
  const endBin = Math.ceil(effectiveMax / binSize) * binSize;

  const bins= [];

  for (let current = startBin; current < endBin; current += binSize) {
    const rangeEnd = current + binSize;
    // Count pilots in this range [current, rangeEnd)
    const count = seniorityList.filter(s => s >= current && s < rangeEnd).length;
    
    bins.push({
      rangeStart: current,
      rangeEnd: rangeEnd,
      count: count,
      label: `${current}`
    });
  }
  
  return bins;
};

export const getRetirementStats = (pilot, allPilots): RetirementStats | null => {
  if (!pilot.retireDate) return null;

  const today = new Date();
  const retireDate = pilot.retireDate;
  const totalPilotsCount = allPilots.length;
  
  // Calculate exact Y/M/D
  let years = retireDate.getFullYear() - today.getFullYear();
  let months = retireDate.getMonth() - today.getMonth();
  let days = retireDate.getDate() - today.getDate();

  if (days < 0) {
    months--;
    const prevMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0);
    days += prevMonth.getDate();
  }
  if (months < 0) {
    years--;
    months += 12;
  }
  
  // Handle case where date is in past
  if (years < 0 || (years === 0 && months < 0 && days < 0)) {
     return {
         timeRemaining: { years: 0, months: 0, days: 0 },
         projectedFinalSeniority: pilot.seniorityNumber,
         totalSeniorRetirements: 0,
         avgProgression: 0,
         retireDate,
         chartData: []
     }
  }

  // Filter pilots senior to me who retire before (or on) my retirement date
  const seniorRetirements = allPilots.filter(p => 
    p.seniorityNumber < pilot.seniorityNumber && 
    p.retireDate && 
    p.retireDate > today && 
    p.retireDate <= retireDate
  );
  
  const totalSeniorRetirements = seniorRetirements.length;
  const projectedFinalSeniority = Math.max(1, pilot.seniorityNumber - totalSeniorRetirements);
  
  // Avg progression per year
  const totalYearsFloat = Math.max(0.1, (retireDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24 * 365.25));
  const avgProgression = Math.round(totalSeniorRetirements / totalYearsFloat);

  // Generate Chart Data (Monthly Buckets)
  const chartData = [];
  
  // Map retirements to months YYYY-MM
  const retirementsMap = new Map();
  seniorRetirements.forEach(p => {
    if(!p.retireDate) return;
    const key = `${p.retireDate.getFullYear()}-${p.retireDate.getMonth()}`;
    retirementsMap.set(key, (retirementsMap.get(key) || 0) + 1);
  });

  let currentSen = pilot.seniorityNumber;
  let iterDate = new Date(today.getFullYear(), today.getMonth(), 1);
  const endDate = new Date(retireDate.getFullYear(), retireDate.getMonth() + 1, 1); // +1 month to capture final month
  
  // Start point
  const startPercent = Math.round((currentSen / totalPilotsCount) * 100);
  chartData.push({
    date: 'Now',
    seniority: currentSen,
    seniorityPercent: startPercent,
    timestamp: new Date().getTime()
  });

  while (iterDate <= endDate) {
     const key = `${iterDate.getFullYear()}-${iterDate.getMonth()}`;
     const count = retirementsMap.get(key) || 0;
     currentSen -= count;
     
     // Calculate % - (Rank / Total) * 100
     const percent = Math.round((Math.max(1, currentSen) / totalPilotsCount) * 100);

     chartData.push({
       date: iterDate.toLocaleDateString('en-US', { month: 'short', year: '2-digit' }),
       seniority: Math.max(1, currentSen),
       seniorityPercent: percent,
       timestamp: iterDate.getTime()
     });
     
     iterDate.setMonth(iterDate.getMonth() + 1);
  }

  return {
    timeRemaining: { years, months, days },
    projectedFinalSeniority,
    totalSeniorRetirements,
    avgProgression,
    retireDate,
    chartData
  };
}
