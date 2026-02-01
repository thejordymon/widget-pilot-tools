import Papa from 'papaparse';

const parseCurrency = (val) => {
  if (!val) return 0;
  const clean = val.replace(/[$,\s]/g, '');
  return parseFloat(clean) || 0;
};

const parseDuration = (val) => {
  if (!val) return "0:00";
  val = val.trim();
  
  if (/^\d+$/.test(val)) {
    return minutesToDuration(parseInt(val, 10));
  }
  
  if (val.includes('.') && !val.includes(':')) {
    const num = parseFloat(val);
    const hrs = Math.floor(num);
    const mins = Math.round((num - hrs) * 60);
    return `${hrs}:${mins.toString().padStart(2, '0')}`;
  }
  
  if (val.includes(':')) {
    const parts = val.split(':');
    if (parts.length === 2 && !isNaN(Number(parts[0]))) {
      return val;
    }
  }
  
  return "0:00";
};

const durationToMinutes = (d) => {
  const [h, m] = d.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};

const minutesToDuration = (m) => {
  const hrs = Math.floor(m / 60);
  const mins = Math.round(m % 60);
  return `${hrs}:${mins.toString().padStart(2, '0')}`;
};

const MONTH_MAP = {
  'JAN': 0, 'FEB': 1, 'MAR': 2, 'APR': 3, 'MAY': 4, 'JUN': 5,
  'JUL': 6, 'AUG': 7, 'SEP': 8, 'OCT': 9, 'NOV': 10, 'DEC': 11
};

const parseDDMMM = (dateStr, periodYear, periodMonthIdx) => {
  const match = dateStr.match(/(\d{1,2})([A-Z]{3})/i);
  if (!match) return dateStr;

  const day = match[1];
  const monStr = match[2].toUpperCase();
  const monIdx = MONTH_MAP[monStr];

  let year = periodYear;
  
  if (periodMonthIdx === 0 && monIdx === 11) {
    year = periodYear - 1;
  } else if (periodMonthIdx === 11 && monIdx === 0) {
    year = periodYear + 1;
  }

  return `${monIdx + 1}/${day}/${year}`;
};

export const normalizeStatement = async (rawText) => {
  return new Promise((resolve) => {
    const result = Papa.parse(rawText, {
      header: false,
      skipEmptyLines: false, 
    });

    const rows = result.data;

    let periodStr = "UNKNOWN";
    let periodYear = new Date().getFullYear();
    let periodMonthIdx = new Date().getMonth();

    for (let i = 0; i < Math.min(rows.length, 50); i++) {
      const rowStr = rows[i].join(' ').toUpperCase();
      const match = rowStr.match(/(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Za-z]*[\s,]+(\d{4})/) || 
                    rowStr.match(/(\d{4})[\s,]+(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)/);
      
      if (match) {
        const p1 = match[1];
        const p2 = match[2];
        const yearStr = p1.match(/\d{4}/) ? p1 : p2;
        const monStr = p1.match(/\d{4}/) ? p2 : p1;
        
        periodYear = parseInt(yearStr, 10);
        periodMonthIdx = MONTH_MAP[monStr.substring(0, 3)];
        periodStr = `${yearStr} ${monStr.substring(0, 3)}`;
        break;
      }
    }

    let rotationStartIdx = -1;
    let flightColMap = { 
      date: -1, flight: -1, from: -1, to: -1, equip: -1, 
      out: -1, in: -1, blockActual: -1, credit: -1, notes: -1 
    };
    
    for (let i = 0; i < rows.length; i++) {
      const rowStr = rows[i].join(' ').toUpperCase();
      if (rowStr.includes('ROTATION DETAILS')) {
        rotationStartIdx = i;
        break;
      }
    }

    if (rotationStartIdx !== -1) {
      for (let i = rotationStartIdx; i < Math.min(rotationStartIdx + 10, rows.length); i++) {
        const row = rows[i].map(c => c?.toString().trim().toUpperCase() || "");
        
        const hasNumber = row.includes('NUMBER') || row.includes('FLIGHT');
        const hasDate = row.includes('DATE');
        const hasFrom = row.includes('FROM') || row.includes('ORIG');

        if (hasNumber && hasDate && hasFrom) {
           row.forEach((col, idx) => {
             if (col === 'NUMBER' || col === 'FLIGHT') flightColMap.flight = idx;
             if (col === 'DATE') flightColMap.date = idx;
             if (col === 'FROM' || col === 'ORIG') flightColMap.from = idx;
             if (col === 'TO' || col === 'DEST') flightColMap.to = idx;
             if (col === 'EQUIP' || col === 'EQP') flightColMap.equip = idx;
             if (col === 'NOTES') flightColMap.notes = idx;
             if (col === 'OUT') flightColMap.out = idx;
             if (col === 'IN') flightColMap.in = idx;
             if (col.includes('BLOCK')) flightColMap.blockActual = idx; 
             if (col.includes('CREDIT') || col.includes('PAY')) flightColMap.credit = idx;
           });
           break;
        }
      }
    }

    const flights = [];
    if (flightColMap.flight !== -1 && flightColMap.date !== -1) {
      let inDataBlock = false;
      for (let i = rotationStartIdx; i < rows.length; i++) {
         const row = rows[i];
         const fNum = row[flightColMap.flight];
         const dateVal = row[flightColMap.date];

         const isDataRow = fNum && fNum.trim().length > 0 && dateVal && /\d{1,2}[A-Z]{3}/i.test(dateVal);

         if (isDataRow) {
           inDataBlock = true;
           flights.push({
             flightNumber: fNum,
             date: parseDDMMM(dateVal, periodYear, periodMonthIdx),
             origin: flightColMap.from !== -1 ? row[flightColMap.from] : '',
             destination: flightColMap.to !== -1 ? row[flightColMap.to] : '',
             equip: flightColMap.equip !== -1 ? row[flightColMap.equip] : '',
             departureTime: flightColMap.out !== -1 ? row[flightColMap.out] : '',
             arrivalTime: flightColMap.in !== -1 ? row[flightColMap.in] : '',
             blockTime: flightColMap.blockActual !== -1 ? parseDuration(row[flightColMap.blockActual]) : '0:00',
             creditHours: flightColMap.credit !== -1 ? parseDuration(row[flightColMap.credit]) : '0:00',
             notes: flightColMap.notes !== -1 ? row[flightColMap.notes] : ''
           });
         } else if (inDataBlock) {
           if (row.every(c => !c || !c.trim())) break;
         }
      }
    }

    let summary = {
      period: periodStr,
      totalAmount: 0,
      totalPayHours: "0:00",
      totalBlockHours: "0:00",
      totalTAFB: "0:00",
      perDiem: 0,
      blockHoursByType: {}
    };

    for (let i = 0; i < rows.length; i++) {
      const rowStr = rows[i].join(' ').toUpperCase();
      if (rowStr.includes('ACTUAL FLIGHT TIME IN BID PERIOD')) {
         for (const col of rows[i]) {
            if (col && /^\d+:\d{2}$/.test(col.trim())) {
              summary.totalBlockHours = parseDuration(col);
              break;
            }
         }
         break;
      }
    }

    let paySummaryIdx = -1;
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].join(' ').toUpperCase().includes('PAY SUMMARY')) {
        paySummaryIdx = i;
        break;
      }
    }

    if (paySummaryIdx !== -1) {
       let domColIdx = -1;
       
       for (let i = paySummaryIdx; i < Math.min(paySummaryIdx + 20, rows.length); i++) {
          const r = rows[i].map(c => c?.toString().trim().toUpperCase());
          for (let j = 0; j < r.length - 1; j++) {
            if (r[j] === 'DOM' && r[j+1] === 'INTL') {
              domColIdx = j;
              break;
            }
          }
          if (domColIdx !== -1) break;
       }

       if (domColIdx !== -1 && domColIdx > 0) {
          const typeColIdx = domColIdx - 1;
          const blockMap = {};
          
          for (let i = paySummaryIdx; i < rows.length; i++) {
             const row = rows[i];
             
             const rowStr = row.join(' ').toUpperCase();
             if (rowStr.includes('ROTATION DETAILS') || rowStr.includes('SICK LEAVE SUMMARY')) break;
             if (row.length <= domColIdx + 1) continue;
             
             const typeVal = row[typeColIdx]?.toString().trim();
             const domVal = row[domColIdx]?.toString().trim();
             const intlVal = row[domColIdx + 1]?.toString().trim();

             if (!typeVal || 
                 ['DOM', 'TYPE', 'BLOCK HOURS', 'EQUIP'].includes(typeVal.toUpperCase()) || 
                 typeVal.toUpperCase().includes('TOTAL') ||
                 typeVal.toUpperCase().includes('SUMMARY')) continue;
             
             const domMin = durationToMinutes(parseDuration(domVal));
             const intlMin = durationToMinutes(parseDuration(intlVal));
             
             if (domMin + intlMin > 0) {
                blockMap[typeVal] = (blockMap[typeVal] || 0) + (domMin + intlMin);
             }
          }
          
          for (const [type, mins] of Object.entries(blockMap)) {
            summary.blockHoursByType[type] = minutesToDuration(mins);
          }
          
          if (summary.totalBlockHours === "0:00") {
             const totalMin = Object.values(blockMap).reduce((a, b) => a + b, 0);
             if (totalMin > 0) summary.totalBlockHours = minutesToDuration(totalMin);
          }
       }
    }

    const payDetails = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowStr = row.join(' ').toUpperCase();

      row.forEach((col, idx) => {
        if (!col) return;
        const str = col.toString().trim().toUpperCase();
        const nextCol = row[idx + 1]?.toString().trim() || "";
        if (str.includes('TAFB') && /^\d+:\d{2}$/.test(nextCol)) summary.totalTAFB = nextCol;
        
        if (str.includes('TOTAL') && (str.includes('PAY') || str.includes('GROSS') || str.includes('AMOUNT'))) {
           const amt = row.find(c => c && c.includes('$'));
           if (amt) summary.totalAmount = Math.max(summary.totalAmount, parseCurrency(amt));
        }
      });

      if (rowStr.includes('ROTATION') || rowStr.includes('DEPARTURE') || rowStr.includes('ARRIVAL')) continue;

      let amountIdx = -1;
      let descIdx = -1;
      let hoursIdx = -1;

      row.forEach((col, idx) => {
        if (!col) return;
        const s = col.toString().trim();
        if (s.startsWith('$') || (s.includes('.') && !isNaN(parseFloat(s.replace(/,/g, ''))) && s.length > 3 && !s.includes(':'))) {
             amountIdx = idx;
        }
        if (/^\d+:\d{2}$/.test(s)) hoursIdx = idx;
      });

      if (amountIdx !== -1) {
        for (let j = 0; j < amountIdx; j++) {
           const candidate = row[j]?.toString().trim();
           if (candidate && candidate.length > 3 && isNaN(Number(candidate)) && !candidate.includes('/') && !candidate.includes(':')) {
             descIdx = j;
             break;
           }
        }

        if (descIdx !== -1) {
           const desc = row[descIdx];
           const amt = parseCurrency(row[amountIdx]);
           
           if (amt > 0 && !desc.toUpperCase().includes('TOTAL') && !desc.toUpperCase().includes('SUMMARY')) {
             let category = "Other";
             
             let notesVal = "";
             for (let k = row.length - 1; k >= 0; k--) {
               const val = row[k]?.toString().trim();
               if (val && k !== amountIdx && k !== descIdx && k !== hoursIdx) {
                 notesVal = val;
                 break;
               }
             }

             if (notesVal) {
                category = notesVal;
                const upperCat = category.toUpperCase();
                if (upperCat.includes("PER DIEM") || upperCat.includes("TAFB")) category = "Per Diem";
                else if (upperCat.includes("TRAINING")) category = "Training";
                else if (upperCat.includes("SICK")) category = "Sick";
                else if (upperCat.includes("VACATION")) category = "Vacation";
                else if (upperCat.includes("ADVANCE")) category = "Advance Pay";
                else if (upperCat.includes("OVERRIDE")) category = "Overrides";
                else if (upperCat.includes("DEADHEAD")) category = "Deadhead";
                else if (/^[A-Z0-9]{4,5}$/.test(upperCat)) category = "Flight Pay";
             } else {
                const upperDesc = desc.toUpperCase();
                if (upperDesc.includes("PER DIEM")) category = "Per Diem";
                else if (upperDesc.includes("TRAINING")) category = "Training";
                else if (upperDesc.includes("SICK")) category = "Sick";
                else if (upperDesc.includes("VACATION")) category = "Vacation";
                else if (upperDesc.includes("FLIGHT") || upperDesc.includes("PAY")) category = "Flight Pay";
             }

             payDetails.push({ description: desc, category, amount: amt, hours: hoursIdx !== -1 ? row[hoursIdx] : "0:00" });
           }
        }
      }
    }

    if (summary.totalAmount === 0) {
      summary.totalAmount = payDetails.reduce((sum, p) => sum + p.amount, 0);
    }
    
    summary.perDiem = payDetails
      .filter(p => p.category === 'Per Diem')
      .reduce((sum, p) => sum + p.amount, 0);

    const flightCreditMin = flights.reduce((sum, f) => sum + durationToMinutes(f.creditHours), 0);
    if (flightCreditMin > 0) {
      summary.totalPayHours = minutesToDuration(flightCreditMin);
    } else {
      const payHoursMin = payDetails
        .filter(p => p.category !== 'Per Diem')
        .reduce((sum, p) => sum + durationToMinutes(p.hours || '0:00'), 0);
      summary.totalPayHours = minutesToDuration(payHoursMin);
    }

    resolve({ summary, payDetails, flights });
  });
};
