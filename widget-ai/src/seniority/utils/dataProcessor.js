const parseDate = (dateStr) => {
  if (!dateStr) return null;
  const match = dateStr.match(/^(\d{1,2})([A-Za-z]{3})(\d{2,4})$/);
  if (!match) {
      const parts = dateStr.split('/');
      if (parts.length === 3) {
          return new Date(parseInt(parts[2]), parseInt(parts[0]) - 1, parseInt(parts[1]));
      }
      return null;
  }

  const day = parseInt(match[1], 10);
  const monthStr = match[2].toUpperCase();
  let year = parseInt(match[3], 10);
  if (year < 100) year += 2000;

  const months = {
    JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5,
    JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11
  };

  return new Date(year, months[monthStr], day);
};

export const cleanId = (id) => {
  if (!id) return '';
  const str = String(id).trim();
  // Strip a leading zero from legacy 7-digit IDs (e.g. 0001167 → 001167)
  const stripped = /^0\d{6}$/.test(str) ? str.slice(1) : str;
  // Always return exactly 6 digits, zero-padded
  return stripped.padStart(6, '0');
};

export const selectLatestPilotSnapshotRows = (newestFirstRows) => {
  const latestRowByEmployeeId = new Map();
  for (const row of newestFirstRows) {
    const employeeId = cleanId(row.employee_id);
    if (employeeId && !latestRowByEmployeeId.has(employeeId)) {
      latestRowByEmployeeId.set(employeeId, row);
    }
  }
  return Array.from(latestRowByEmployeeId.values());
};

// Apply after latest-row selection, not before: an older unretired row must
// never replace a newer row whose retirement date has passed.
export const excludeRetiredPilotRows = (rows, today = new Date().toISOString().slice(0, 10)) =>
  rows.filter(row => !row.retire_date || String(row.retire_date).slice(0, 10) >= today);

export const parseAECSV = (csvText) => {
  const lines = csvText.trim().split('\n');
  const aeData = [];
  let startIdx = -1;

  for (let i = 0; i < lines.length; i++) {
     const lower = lines[i].toLowerCase();
     const hasAwardDate = lower.includes('award date') || lower.includes('award_date');
     const hasAwardType = lower.includes('awd type') || lower.includes('award type') || lower.includes('awd_type') || lower.includes('award_type');
     if (hasAwardDate && hasAwardType) {
       startIdx = i + 1;
       break;
     }
  }

  if (startIdx === -1) return [];

  for (let i = startIdx; i < lines.length; i++) {
     const line = lines[i].trim();
     if (!line) continue;

     const cols = line.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/).map(s => s.trim().replace(/^"|"$/g, ''));
     if (cols.length < 6) continue;

     const catParts = cols[2].split('-');
     const base = catParts[0] || '';
     const fleet = catParts[1] || '';
     const seatRaw = catParts[2] || '';
     let seat = seatRaw;
     if (seatRaw === 'CA') seat = 'A';
     if (seatRaw === 'FO') seat = 'B';

     const awardDate = cols[0];
     const conversionDate = parseDate(cols[10]);

     aeData.push({
       awardDate,
       awardType: cols[1],
       category: cols[2],
       base,
       fleet,
       seat,
       employeeId: cleanId(cols[3]),
       name: cols[4],
       seniorityNumber: parseFloat(cols[5]),
       convOutOfSeq: cols[6] === 'Y',
       previousCategory: cols[7],
       bypassAward: cols[8] === 'Y',
       trainingMonth: cols[9] || null,
       conversionDate,
       outsideFlyingHours: cols[11] === 'Y'
     });
  }
  return aeData;
};

export const parseCSV = (csvText) => {
  const lines = csvText.trim().split('\n');
  const pilots = [];
  let startIdx = 0;

  for (let i = 0; i < lines.length; i++) {
    if (lines[i].includes('SENIORITY_NBR')) {
      startIdx = i + 1;
      break;
    }
  }

  for (let i = startIdx; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    const matches = line.match(/(".*?"|[^",\s]+)(?=\s*,|\s*$)/g);
    const cols = matches ? matches.map(s => s.replace(/^"|"$/g, '').replace(/,\s+/g, ', ')) : line.split(',');

    if (cols.length < 5) continue;

    const rawCat = cols[3] || "";
    const seatChar = rawCat.slice(-1);
    const seat = (seatChar === 'A' || seatChar === 'B') ? seatChar : 'B';
    const base = rawCat.substring(0, 3);
    const fleet = rawCat.substring(3, rawCat.length - 1);

    pilots.push({
      seniorityNumber: parseInt(cols[0], 10),
      employeeId: cleanId(cols[1]),
      name: cols[2],
      category: rawCat,
      base,
      fleet,
      seat,
      hireDate: parseDate(cols[4]),
      retireDate: parseDate(cols[5])
    });
  }

  return pilots;
};

export const parseProjectionCSV = (csvText) => {
  const lines = csvText.trim().split('\n');
  const pilots = [];
  let startIdx = -1;

  for (let i = 0; i < lines.length; i++) {
     if (lines[i].includes('SNRTY_NBR') && lines[i].includes('seq')) {
       startIdx = i + 1;
       break;
     }
  }

  if (startIdx === -1) return [];

  for (let i = startIdx; i < lines.length; i++) {
     const line = lines[i].trim();
     if (!line) continue;

     const matches = line.match(/(".*?"|[^",\s]+)(?=\s*,|\s*$)/g);
     const cols = matches ? matches.map(s => s.replace(/^"|"$/g, '').replace(/,\s+/g, ', ')) : line.split(',');

     if (cols.length < 7) continue;

     pilots.push({
       rank: parseInt(cols[0], 10),
       seniorityNumber: parseInt(cols[1], 10),
       employeeId: cleanId(cols[2]),
       base: cols[4],
       fleet: cols[5],
       seat: cols[6] || 'B'
     });
  }

  pilots.sort((a, b) => a.seniorityNumber - b.seniorityNumber);

  return pilots.map((p, index) => ({
    ...p,
    seniorityNumber: index + 1
  }));
};

export const parseBidDataCSV = (csvText) => {
  const lines = csvText.trim().split('\n');
  const bidData = [];
  let startIdx = -1;

  for (let i = 0; i < lines.length; i++) {
     if (lines[i].toLowerCase().includes('res or line') && lines[i].toLowerCase().includes('vacation')) {
       startIdx = i + 1;
       break;
     }
  }

  if (startIdx === -1) return [];

  for (let i = startIdx; i < lines.length; i++) {
     const line = lines[i].trim();
     if (!line) continue;
     const cols = line.split(',');
     if (cols.length < 6) continue;

     const catParts = cols[1].split('-');
     if (catParts.length < 3) continue;

     bidData.push({
       period: cols[0],
       base: catParts[0],
       fleet: catParts[1],
       seat: catParts[2] || 'B',
       seniorityNumber: parseInt(cols[2], 10),
       employeeId: cleanId(cols[3]),
       isLineHolder: cols[4].toUpperCase().includes('LINE'),
       hasVacation: cols[5].toUpperCase().includes('YES')
     });
  }
  return bidData;
};

export const getCategoryStats = (pilots, base, fleet, seat) => {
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

export const projectUpgrade = (allPilots, mySeniority, targetBase, targetFleet, targetSeat) => {
  const categoryPilots = allPilots.filter(p =>
    p.base === targetBase &&
    p.fleet === targetFleet &&
    p.seat === targetSeat
  );

  const seniorityList = categoryPilots.map(p => p.seniorityNumber);
  const juniorSeniorityInGroup = seniorityList.length > 0 ? Math.max(...seniorityList) : 0;
  const betterThanMe = seniorityList.filter(num => num < mySeniority).length;
  const myRank = betterThanMe + 1;
  const totalInCat = seniorityList.length + 1;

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

export const estimateHoldingDate = (currentSeniority, targetSeniority, allPilots) => {
   if (currentSeniority <= targetSeniority) return new Date();

   const spotsToGain = currentSeniority - targetSeniority;
   const seniorRetirements = allPilots
     .filter(p => p.seniorityNumber < currentSeniority && p.retireDate)
     .map(p => p.retireDate)
     .sort((a, b) => a.getTime() - b.getTime());

   if (spotsToGain > seniorRetirements.length) return null;
   return seniorRetirements[spotsToGain - 1];
};

export const getUniqueValues = (pilots) => {
  const bases = Array.from(new Set(pilots.map(p => p.base))).sort();
  const fleets = Array.from(new Set(pilots.map(p => p.fleet))).sort();
  return { bases, fleets };
};

export const getSeniorityDistribution = (categoryPilots, mySeniority, binSize = 250) => {
  if (categoryPilots.length === 0) return [];

  const seniorityList = categoryPilots.map(p => p.seniorityNumber);
  const minSen = Math.min(...seniorityList);
  const maxSen = Math.max(...seniorityList);

  const effectiveMin = Math.min(minSen, mySeniority);
  const effectiveMax = Math.max(maxSen, mySeniority);

  const startBin = Math.floor(effectiveMin / binSize) * binSize;
  const endBin = Math.ceil(effectiveMax / binSize) * binSize;

  const bins = [];

  for (let current = startBin; current < endBin; current += binSize) {
    const rangeEnd = current + binSize;
    const count = seniorityList.filter(s => s >= current && s < rangeEnd).length;
    bins.push({
      rangeStart: current,
      rangeEnd,
      count,
      label: `${current}`
    });
  }

  return bins;
};

export const getRetirementStats = (pilot, allPilots) => {
  if (!pilot.retireDate) return null;

  const today = new Date();
  const retireDate = pilot.retireDate;
  const totalPilotsCount = allPilots.length;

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

  if (years < 0 || (years === 0 && months < 0 && days < 0)) {
     return {
         timeRemaining: { years: 0, months: 0, days: 0 },
         projectedFinalSeniority: pilot.seniorityNumber,
         totalSeniorRetirements: 0,
         avgProgression: 0,
         retireDate,
         chartData: []
     };
  }

  const seniorRetirements = allPilots.filter(p =>
    p.seniorityNumber < pilot.seniorityNumber &&
    p.retireDate &&
    p.retireDate > today &&
    p.retireDate <= retireDate
  );

  const totalSeniorRetirements = seniorRetirements.length;
  const projectedFinalSeniority = Math.max(1, pilot.seniorityNumber - totalSeniorRetirements);
  const totalYearsFloat = Math.max(0.1, (retireDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24 * 365.25));
  const avgProgression = Math.round(totalSeniorRetirements / totalYearsFloat);

  const chartData = [];
  const retirementsMap = new Map();

  seniorRetirements.forEach(p => {
    if (!p.retireDate) return;
    const key = `${p.retireDate.getFullYear()}-${p.retireDate.getMonth()}`;
    retirementsMap.set(key, (retirementsMap.get(key) || 0) + 1);
  });

  let currentSen = pilot.seniorityNumber;
  let iterDate = new Date(today.getFullYear(), today.getMonth(), 1);
  const endDate = new Date(retireDate.getFullYear(), retireDate.getMonth() + 1, 1);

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
};
