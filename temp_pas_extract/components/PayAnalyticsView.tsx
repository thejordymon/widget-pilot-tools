
import React, { useMemo, useState, useEffect } from 'react';
import { NormalizedStatement } from '../types';
import { Wallet, Clock, Plane, Briefcase, Calendar, TrendingUp, Percent, Coins, BarChart3, Download } from 'lucide-react';
import { downloadCSV } from '../utils/csvUtils';

interface PayAnalyticsViewProps {
  data: NormalizedStatement[];
  hideControls?: boolean;
}

const COLORS = [
  '#4F46E5', // Indigo 600
  '#10B981', // Emerald 500
  '#F59E0B', // Amber 500
  '#EC4899', // Pink 500
  '#3B82F6', // Blue 500
  '#8B5CF6', // Violet 500
  '#6366F1', // Indigo 500
  '#14B8A6', // Teal 500
];

const MONTH_ORDER: Record<string, number> = {
  'JAN': 0, 'FEB': 1, 'MAR': 2, 'APR': 3, 'MAY': 4, 'JUN': 5,
  'JUL': 6, 'AUG': 7, 'SEP': 8, 'OCT': 9, 'NOV': 10, 'DEC': 11
};

// Helper to convert HH:MM string to decimal hours
const parseDuration = (durationStr: string | undefined): number => {
  if (!durationStr || typeof durationStr !== 'string') return 0;
  const parts = durationStr.split(':');
  if (parts.length !== 2) return 0;
  const hours = parseInt(parts[0], 10);
  const minutes = parseInt(parts[1], 10);
  return hours + (minutes / 60);
};

const formatCurrency = (val: number) => 
  `$${val.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;

const formatDecimalHours = (val: number) => 
  `${Math.floor(val)}:${Math.round((val % 1) * 60).toString().padStart(2, '0')}`;

const normalizeCategory = (cat: string) => {
  const lower = cat.toLowerCase();
  if (lower.includes('per diem') || lower.includes('tafb')) {
    return 'Per Diem';
  }
  return cat;
};

const PayAnalyticsView: React.FC<PayAnalyticsViewProps> = ({ data, hideControls = false }) => {
  const [selectedYear, setSelectedYear] = useState<string>('');

  // Extract available years
  const availableYears = useMemo(() => {
    const years = new Set<string>();
    data.forEach(d => {
      const match = d.summary.period?.match(/\d{4}/);
      if (match) years.add(match[0]);
    });
    return Array.from(years).sort().reverse();
  }, [data]);

  useEffect(() => {
    if (availableYears.length > 0 && (!selectedYear || !availableYears.includes(selectedYear))) {
      setSelectedYear(availableYears[0]);
    }
  }, [availableYears, selectedYear]);

  // Filter data based on selected year
  const filteredData = useMemo(() => {
    if (!selectedYear) return data;
    return data.filter(d => d.summary.period?.includes(selectedYear));
  }, [data, selectedYear]);

  // --- Data Processing ---

  // 1. Identify all unique Categories (Broad grouping based on Notes)
  const allCategories = useMemo(() => {
    const cats = new Set<string>();
    filteredData.forEach(statement => {
      statement.payDetails.forEach(detail => {
        const rawCat = detail.category || "Other";
        cats.add(normalizeCategory(rawCat));
      });
    });
    return Array.from(cats).sort();
  }, [filteredData]);

  // 2. Prepare Month-by-Month Chart Data (Sorted)
  const chartData = useMemo(() => {
    const rawData = filteredData.map(statement => {
      const breakdown: Record<string, { amount: number, hours: number }> = {};
      let totalAmount = 0;
      let totalHours = 0;
      
      statement.payDetails.forEach(detail => {
        const rawCat = detail.category || "Other";
        const cat = normalizeCategory(rawCat);
        const isPerDiem = cat === 'Per Diem';
        
        if (!breakdown[cat]) breakdown[cat] = { amount: 0, hours: 0 };
        
        breakdown[cat].amount += detail.amount;
        
        // Only add hours if NOT Per Diem
        const hrs = parseDuration(detail.hours);
        if (!isPerDiem) {
          breakdown[cat].hours += hrs;
          totalHours += hrs;
        }
        
        totalAmount += detail.amount;
      });

      return {
        monthRaw: statement.summary.period, // "2024 AUG"
        monthName: statement.summary.period?.replace(/\d{4}/, '').trim() || '', // "AUG"
        breakdown,
        totalAmount,
        totalHours
      };
    });

    // Sort by Month Index
    return rawData.sort((a, b) => {
      const idxA = MONTH_ORDER[a.monthName.toUpperCase().substring(0, 3)] ?? 0;
      const idxB = MONTH_ORDER[b.monthName.toUpperCase().substring(0, 3)] ?? 0;
      return idxA - idxB;
    });
  }, [filteredData]);

  // 3. Prepare Year Totals for Pie Chart & Table
  const yearTotals = useMemo(() => {
    const totals: Record<string, { amount: number, hours: number }> = {};
    
    filteredData.forEach(statement => {
      statement.payDetails.forEach(detail => {
        const rawCat = detail.category || "Other";
        const cat = normalizeCategory(rawCat);
        const isPerDiem = cat === 'Per Diem';

        if (!totals[cat]) totals[cat] = { amount: 0, hours: 0 };
        totals[cat].amount += detail.amount;
        
        // Exclude Per Diem hours from totals
        if (!isPerDiem) {
          totals[cat].hours += parseDuration(detail.hours);
        }
      });
    });

    return Object.entries(totals)
      .map(([category, val]) => ({ category, ...val }))
      .sort((a, b) => b.amount - a.amount); // Sort Largest to Smallest
  }, [filteredData]);

  // Split totals for Table Display
  const { standardRows, perDiemRow, subTotals } = useMemo(() => {
    const standard = yearTotals.filter(r => r.category !== 'Per Diem');
    const perDiem = yearTotals.find(r => r.category === 'Per Diem');
    
    const subTotalAmount = standard.reduce((sum, r) => sum + r.amount, 0);
    const subTotalHours = standard.reduce((sum, r) => sum + r.hours, 0);

    return {
      standardRows: standard,
      perDiemRow: perDiem,
      subTotals: { amount: subTotalAmount, hours: subTotalHours }
    };
  }, [yearTotals]);

  // 4. Calculate Fleet Breakdown
  const fleetBreakdown = useMemo(() => {
    const fleetMap: Record<string, number> = {};
    filteredData.forEach(statement => {
       if (statement.summary.blockHoursByType) {
         Object.entries(statement.summary.blockHoursByType).forEach(([type, dur]) => {
            fleetMap[type] = (fleetMap[type] || 0) + parseDuration(dur);
         });
       }
    });
    return Object.entries(fleetMap).sort((a, b) => b[1] - a[1]);
  }, [filteredData]);


  // --- Metrics Calculation ---
  const metrics = useMemo(() => {
    const totalPay = filteredData.reduce((sum, d) => sum + (d.summary.totalAmount || 0), 0);
    const totalBlockHrs = filteredData.reduce((sum, d) => sum + parseDuration(d.summary.totalBlockHours), 0);
    const totalCreditHrs = filteredData.reduce((sum, d) => sum + parseDuration(d.summary.totalPayHours), 0);
    
    // Work Days
    const uniqueDates = new Set<string>();
    filteredData.forEach(d => d.flights.forEach(f => { if(f.date) uniqueDates.add(f.date); }));
    const totalWorkDays = uniqueDates.size;
    const months = filteredData.length || 1;

    // Quality of Life Metrics
    const payPerBlock = totalBlockHrs > 0 ? totalPay / totalBlockHrs : 0;
    const creditBlockRatio = totalBlockHrs > 0 ? totalCreditHrs / totalBlockHrs : 0;
    const payPerDay = totalWorkDays > 0 ? totalPay / totalWorkDays : 0;

    return {
      totalPay,
      totalBlockHrs,
      totalCreditHrs,
      totalWorkDays,
      avgPay: totalPay / months,
      avgBlock: totalBlockHrs / months,
      avgCredit: totalCreditHrs / months,
      payPerBlock,
      creditBlockRatio,
      payPerDay
    };
  }, [filteredData]);

  const handleDownloadCategoryCSV = () => {
    const rows = [
      ...standardRows,
      ...(perDiemRow ? [perDiemRow] : [])
    ].map(r => ({
      Category: r.category,
      Hours: r.hours > 0 ? formatDecimalHours(r.hours) : '0:00',
      Amount: r.amount.toFixed(2),
      PercentPay: metrics.totalPay > 0 ? ((r.amount / metrics.totalPay) * 100).toFixed(2) : '0.00'
    }));

    downloadCSV(rows, ['Category', 'Hours', 'Amount', 'PercentPay'], `Category_Summary_${selectedYear}.csv`);
  };

  const maxVal = Math.max(...chartData.map(d => d.totalAmount)) * 1.15 || 1000;
  const chartHeight = 320;

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-500">
      
      {/* Year Selector - Hidden if hideControls is true */}
      {availableYears.length > 0 && !hideControls && (
        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div className="flex items-center gap-2 text-slate-500 text-sm font-medium pl-2">
            <Calendar size={18} />
            <span>Select Year:</span>
          </div>
          <div className="flex gap-2">
            {availableYears.map(year => (
              <button
                key={year}
                onClick={() => setSelectedYear(year)}
                className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition-all ${
                  selectedYear === year 
                    ? 'bg-indigo-600 text-white shadow-md' 
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {year}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Top Cards - Totals */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard icon={<Wallet />} color="indigo" label={`Gross Pay (${selectedYear})`} value={formatCurrency(metrics.totalPay)} subValue={`Avg: ${formatCurrency(metrics.avgPay)}/mo`} />
        <MetricCard icon={<Clock />} color="emerald" label={`Total Pay/Credit Hours`} value={formatDecimalHours(metrics.totalCreditHrs)} subValue={`Avg: ${formatDecimalHours(metrics.avgCredit)}/mo`} />
        <MetricCard icon={<Plane />} color="blue" label={`Total Block Hours`} value={formatDecimalHours(metrics.totalBlockHrs)} subValue={`Avg: ${formatDecimalHours(metrics.avgBlock)}/mo`} />
        <MetricCard icon={<Briefcase />} color="amber" label="Work Days" value={metrics.totalWorkDays.toString()} subValue="Days on Duty" />
      </div>

      {/* Quality of Life Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <MetricCard 
          icon={<TrendingUp />} 
          color="rose" 
          label="Real Hourly Yield" 
          value={formatCurrency(metrics.payPerBlock)} 
          subValue="Total Pay / Block Hour" 
        />
        <MetricCard 
          icon={<Percent />} 
          color="violet" 
          label="Schedule Efficiency" 
          value={`${(metrics.creditBlockRatio * 100).toFixed(1)}%`} 
          subValue="Credit / Block Ratio" 
        />
        <MetricCard 
          icon={<Coins />} 
          color="cyan" 
          label="Daily Value" 
          value={formatCurrency(metrics.payPerDay)} 
          subValue="Pay / Duty Day" 
        />
      </div>

       {/* Fleet Breakdown Section (Moved Above Chart) */}
      {fleetBreakdown.length > 0 && (
         <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
            <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
               <BarChart3 className="text-indigo-500" size={20} />
               Block Hours by Aircraft Fleet
            </h3>
            <div className="flex gap-2 mb-4 flex-wrap">
               {fleetBreakdown.map(([type, hrs], i) => (
                  <div key={type} className="flex-1 min-w-[140px] bg-slate-50 rounded-lg p-3 border border-slate-100 flex flex-col items-center justify-center">
                      <span className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">{type}</span>
                      <span className="text-xl font-bold text-slate-800">{formatDecimalHours(hrs)}</span>
                      <span className="text--[10px] text-slate-400">
                         {((hrs / metrics.totalBlockHrs) * 100).toFixed(1)}% of total
                      </span>
                  </div>
               ))}
            </div>
         </div>
      )}

      {/* Monthly Chart */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <div className="flex justify-between items-center mb-10">
          <h3 className="text-lg font-bold text-slate-800">{selectedYear} Monthly Pay Breakdown</h3>
          <div className="text-sm font-medium text-slate-500">
            Total Year: <span className="text-slate-900 font-bold">{formatCurrency(metrics.totalPay)}</span>
          </div>
        </div>
        
        {chartData.length > 0 ? (
          <div className="relative h-[360px] w-full flex items-end justify-between gap-4 px-2 pb-16 border-b border-slate-200">
            {/* Grid Lines */}
            <div className="absolute inset-0 pointer-events-none flex flex-col justify-between text-xs text-slate-300 pb-16">
               {[...Array(5)].map((_, i) => <div key={i} className="border-t border-slate-100 w-full h-0"></div>)}
            </div>

            {chartData.map((item, idx) => (
              // Added hover:z-30 to bring hovered column to top for tooltips
              <div key={idx} className="relative flex-1 flex flex-col justify-end h-full group z-10 hover:z-30">
                {/* Tooltip */}
                <div className="opacity-0 group-hover:opacity-100 absolute bottom-1/2 left-1/2 -translate-x-1/2 mb-4 w-52 bg-slate-800 text-white text-xs rounded-lg p-3 shadow-xl pointer-events-none transition-opacity z-50">
                  <div className="font-bold border-b border-slate-600 pb-2 mb-2 text-sm">{item.monthName} {selectedYear}</div>
                  <div className="space-y-1">
                    {/* Reverse map to match stack order (bottom up vs top down in tooltip) */}
                    {[...allCategories].reverse().map((cat, i) => {
                      const originalIndex = allCategories.indexOf(cat);
                      const val = item.breakdown[cat];
                      if (!val || val.amount === 0) return null;
                      return (
                        <div key={cat} className="flex justify-between items-center">
                          <span className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full" style={{ background: COLORS[originalIndex % COLORS.length] }}></span>
                            <span className="text-slate-300">{cat}</span>
                          </span>
                          <span className="text-right">
                             <div>${val.amount.toLocaleString()}</div>
                             {/* Only show hours if > 0 (Per Diem will be 0) */}
                             {val.hours > 0 && <div className="text-[9px] text-slate-400">{formatDecimalHours(val.hours)}</div>}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Stacked Bars */}
                <div className="w-full max-w-[60px] mx-auto flex flex-col-reverse rounded-t-sm overflow-hidden shadow-sm">
                  {allCategories.map((cat, i) => {
                    const val = item.breakdown[cat];
                    const amount = val ? val.amount : 0;
                    const height = maxVal > 0 ? (amount / maxVal) * chartHeight : 0;
                    if (height <= 0) return null;
                    return (
                      <div 
                        key={cat}
                        style={{ height: `${height}px`, backgroundColor: COLORS[i % COLORS.length] }}
                        className="w-full hover:brightness-110 transition-all border-b border-white/10"
                      />
                    );
                  })}
                </div>

                {/* X-Axis and Totals (Moved to bottom) */}
                <div className="absolute top-full mt-2 left-0 right-0 text-center flex flex-col items-center">
                  <div className="mb-1 flex flex-col items-center">
                     <span className="text-xs font-bold text-slate-700">{formatCurrency(item.totalAmount)}</span>
                     <span className="text-[10px] font-medium text-slate-400">{formatDecimalHours(item.totalHours)}</span>
                  </div>
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-tight border-t border-slate-200 pt-1 w-full">{item.monthName}</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="h-[300px] flex items-center justify-center text-slate-400">No data available</div>
        )}
      </div>
      
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Pie Chart Section */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col">
           <h3 className="text-lg font-bold text-slate-800 mb-6">Total Pay Distribution</h3>
           <div className="flex-1 flex items-center justify-center min-h-[300px]">
             <SimplePieChart data={yearTotals.map((t, i) => {
               // Map category to color index
               const catIdx = allCategories.indexOf(t.category);
               return {
                 label: t.category,
                 value: t.amount,
                 hours: t.hours,
                 color: COLORS[catIdx % COLORS.length]
               };
             })} />
           </div>
        </div>

        {/* Detailed Table Section */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col">
          <div className="flex items-center justify-between mb-6">
             <h3 className="text-lg font-bold text-slate-800">Category Detail Summary</h3>
             <button onClick={handleDownloadCategoryCSV} className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors" title="Download CSV">
                <Download size={20} />
             </button>
          </div>
          <div className="flex-1 overflow-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-slate-500 uppercase bg-slate-50 border-b border-slate-100">
                <tr>
                  <th className="px-4 py-3 rounded-tl-lg">Category</th>
                  <th className="px-4 py-3 text-right">Hours</th>
                  <th className="px-4 py-3 text-right">% Pay</th>
                  <th className="px-4 py-3 text-right rounded-tr-lg">Total Pay</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {/* Standard Categories */}
                {standardRows.map((row, i) => {
                   const catIdx = allCategories.indexOf(row.category);
                   const percent = metrics.totalPay > 0 ? (row.amount / metrics.totalPay) * 100 : 0;
                   return (
                    <tr key={i} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium text-slate-700 flex items-center gap-2">
                         <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: COLORS[catIdx % COLORS.length] }}></span>
                         {row.category}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-500 font-mono">
                        {row.hours > 0 ? formatDecimalHours(row.hours) : '-'}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-500 font-mono">
                        {percent.toFixed(1)}%
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-slate-800">
                        {formatCurrency(row.amount)}
                      </td>
                    </tr>
                   );
                })}
                
                {/* Subtotal Row */}
                <tr className="bg-slate-50/50 border-t-2 border-slate-100">
                   <td className="px-4 py-3 font-bold text-slate-600 italic">Subtotal</td>
                   <td className="px-4 py-3 text-right font-bold text-slate-600">{formatDecimalHours(subTotals.hours)}</td>
                   <td className="px-4 py-3 text-right font-bold text-slate-600">
                     {metrics.totalPay > 0 ? ((subTotals.amount / metrics.totalPay) * 100).toFixed(1) : '0.0'}%
                   </td>
                   <td className="px-4 py-3 text-right font-bold text-slate-600">{formatCurrency(subTotals.amount)}</td>
                </tr>

                {/* Per Diem Row (If exists) */}
                {perDiemRow && (
                  <tr className="hover:bg-slate-50 text-slate-500">
                      <td className="px-4 py-3 font-medium flex items-center gap-2">
                         <span className="w-2.5 h-2.5 rounded-full bg-slate-300"></span>
                         {perDiemRow.category}
                      </td>
                      <td className="px-4 py-3 text-right font-mono">-</td>
                      <td className="px-4 py-3 text-right font-mono">
                        {metrics.totalPay > 0 ? ((perDiemRow.amount / metrics.totalPay) * 100).toFixed(1) : '0.0'}%
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-slate-600">
                        {formatCurrency(perDiemRow.amount)}
                      </td>
                  </tr>
                )}
              </tbody>
              <tfoot className="bg-slate-50 font-bold border-t-2 border-slate-200">
                <tr>
                   <td className="px-4 py-3 text-slate-800">Total</td>
                   <td className="px-4 py-3 text-right text-slate-800">{formatDecimalHours(subTotals.hours)}</td>
                   <td className="px-4 py-3 text-right text-slate-800">100.0%</td>
                   <td className="px-4 py-3 text-right text-indigo-600">{formatCurrency(metrics.totalPay)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>
      
    </div>
  );
};

// --- Sub Components ---

const MetricCard = ({ icon, label, value, subValue, color }: any) => {
  let bgClass = 'bg-slate-50 text-slate-600';
  
  if (color === 'indigo') bgClass = 'bg-indigo-50 text-indigo-600';
  else if (color === 'emerald') bgClass = 'bg-emerald-50 text-emerald-600';
  else if (color === 'blue') bgClass = 'bg-blue-50 text-blue-600';
  else if (color === 'amber') bgClass = 'bg-amber-50 text-amber-600';
  else if (color === 'rose') bgClass = 'bg-rose-50 text-rose-600';
  else if (color === 'violet') bgClass = 'bg-violet-50 text-violet-600';
  else if (color === 'cyan') bgClass = 'bg-cyan-50 text-cyan-600';

  return (
    <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between h-full hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between mb-2">
        <div className={`p-2 rounded-lg ${bgClass}`}>
          {React.cloneElement(icon, { size: 20 })}
        </div>
      </div>
      <div>
        <div className="text-slate-400 text-[10px] font-bold uppercase tracking-wider">{label}</div>
        <div className="text-2xl font-bold text-slate-800 mt-1">{value}</div>
        {subValue && <div className="text-xs text-slate-500 mt-1 font-medium">{subValue}</div>}
      </div>
    </div>
  );
};

// Simple SVG Pie Chart Component
const SimplePieChart = ({ data }: { data: { label: string, value: number, hours: number, color: string }[] }) => {
  const total = data.reduce((sum, d) => sum + d.value, 0);
  const [hoveredSlice, setHoveredSlice] = useState<{ label: string, value: number, hours: number, percent: number } | null>(null);
  let cumulativePercent = 0;

  const getCoordinatesForPercent = (percent: number) => {
    const x = Math.cos(2 * Math.PI * percent);
    const y = Math.sin(2 * Math.PI * percent);
    return [x, y];
  };

  if (total === 0) return <div className="text-slate-400 text-sm">No data</div>;

  const centerLabel = hoveredSlice ? hoveredSlice.label : "Total";
  const centerValue = hoveredSlice ? `$${hoveredSlice.value.toLocaleString()}` : `$${total.toLocaleString()}`;
  const centerSub = hoveredSlice ? `${hoveredSlice.percent.toFixed(1)}%` : "";

  return (
    <div className="relative w-64 h-64 group">
       {/* Central Info Overlay (Donut style) */}
       <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
          <div className="bg-white/95 backdrop-blur-sm rounded-full w-32 h-32 flex flex-col items-center justify-center shadow-sm border border-slate-100 transition-all duration-200">
             <div className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold mb-0.5 truncate max-w-[100px] px-2">{centerLabel}</div>
             <div className="text-lg font-bold text-slate-800">{centerValue}</div>
             {centerSub && <div className="text-xs font-medium text-indigo-600">{centerSub}</div>}
             {hoveredSlice && hoveredSlice.hours > 0 && <div className="text-[10px] text-slate-400 mt-0.5">{formatDecimalHours(hoveredSlice.hours)} hrs</div>}
          </div>
       </div>

      <svg viewBox="-1 -1 2 2" className="transform -rotate-90 w-full h-full overflow-visible">
        {data.map((slice, i) => {
          if (slice.value === 0) return null;
          const startPercent = cumulativePercent;
          const slicePercent = slice.value / total;
          cumulativePercent += slicePercent;
          const endPercent = cumulativePercent;

          const [startX, startY] = getCoordinatesForPercent(startPercent);
          const [endX, endY] = getCoordinatesForPercent(endPercent);

          const largeArcFlag = slicePercent > 0.5 ? 1 : 0;

          const pathData = `
            M 0 0
            L ${startX} ${startY}
            A 1 1 0 ${largeArcFlag} 1 ${endX} ${endY}
            Z
          `;

          return (
            <g key={i} className="group/slice relative">
               <path 
                 d={pathData} 
                 fill={slice.color} 
                 stroke="white" 
                 strokeWidth="0.02" 
                 className="transition-all duration-300 hover:scale-105 hover:z-20 origin-center cursor-pointer opacity-90 hover:opacity-100"
                 onMouseEnter={() => setHoveredSlice({ ...slice, percent: slicePercent * 100 })}
                 onMouseLeave={() => setHoveredSlice(null)}
               />
               <title>{`${slice.label}\nPay: $${slice.value.toLocaleString()} (${(slicePercent * 100).toFixed(1)}%)\nHours: ${formatDecimalHours(slice.hours)}`}</title>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

export default PayAnalyticsView;
