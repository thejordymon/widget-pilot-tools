import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  Plane, 
  Files, 
  ChevronRight, 
  Download, 
  Trash2,
  Combine,
  Wallet,
  Clock,
  Loader2,
  CheckCircle2,
  Table,
  PieChart,
  Filter,
  EyeOff,
  Info,
  Upload,
  FileText,
  X,
  ChevronDown,
  Calendar,
  TrendingUp,
  Percent,
  Coins,
  Briefcase
} from 'lucide-react';
import { readFileAsText, downloadCSV } from './pasCsvUtils';
import { normalizeStatement } from './pasNormalizationService';

const SAMPLE_DATA = [
  {
    summary: { period: "2024 JAN", totalAmount: 18240, totalPayHours: "85:30", totalBlockHours: "82:00", totalTAFB: "300:00", perDiem: 850 },
    payDetails: [
      { description: "Flight Advance", category: "Advance Pay", amount: 6500, hours: "0:00" },
      { description: "737 Captain Pay", category: "Flight Pay", amount: 9800, hours: "78:00" },
      { description: "Training", category: "Training", amount: 1090, hours: "7:30" },
      { description: "Per Diem Non-Tax", category: "Per Diem", amount: 850, hours: "300:00" }
    ],
    flights: [
      { flightNumber: "1203", date: "01/05/2024", equip: "B737", origin: "ATL", destination: "LAX", blockTime: "5:10", creditHours: "5:10", notes: "" },
      { flightNumber: "1440", date: "01/06/2024", equip: "B737", origin: "LAX", destination: "JFK", blockTime: "5:30", creditHours: "5:30", notes: "" }
    ]
  },
  {
    summary: { period: "2024 FEB", totalAmount: 19500, totalPayHours: "90:00", totalBlockHours: "88:00", totalTAFB: "310:00", perDiem: 920 },
    payDetails: [
      { description: "Flight Advance", category: "Advance Pay", amount: 6500, hours: "0:00" },
      { description: "737 Captain Pay", category: "Flight Pay", amount: 11200, hours: "85:00" },
      { description: "International Override", category: "Overrides", amount: 880, hours: "5:00" },
      { description: "Per Diem Non-Tax", category: "Per Diem", amount: 920, hours: "310:00" }
    ],
    flights: [
      { flightNumber: "85", date: "02/10/2024", equip: "B737", origin: "JFK", destination: "LHR", blockTime: "7:00", creditHours: "7:00", notes: "" }
    ]
  },
  {
    summary: { period: "2024 MAR", totalAmount: 16800, totalPayHours: "75:00", totalBlockHours: "72:00", totalTAFB: "250:00", perDiem: 700 },
    payDetails: [
      { description: "Flight Advance", category: "Advance Pay", amount: 6500, hours: "0:00" },
      { description: "737 Captain Pay", category: "Flight Pay", amount: 9100, hours: "70:00" },
      { description: "Sick Pay", category: "Sick", amount: 500, hours: "5:00" },
      { description: "Per Diem Non-Tax", category: "Per Diem", amount: 700, hours: "250:00" }
    ],
    flights: [
      { flightNumber: "299", date: "03/12/2024", equip: "B737", origin: "ATL", destination: "MCO", blockTime: "1:30", creditHours: "1:30", notes: "" }
    ]
  }
];

const generateTeaserData = () => {
  const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  return months.map((m, i) => {
    const seasonality = 1 + (Math.sin((i / 11) * Math.PI) * 0.3);
    const baseAmount = 20000;
    const totalAmount = Math.floor(baseAmount * seasonality + (Math.random() * 4000));
    const perDiem = 800 + (Math.random() * 200);
    const flightPay = totalAmount - perDiem - 1000;

    return {
      summary: {
        period: `2025 ${m}`,
        totalAmount: totalAmount,
        totalPayHours: `${85 + Math.floor(Math.random() * 10)}:${Math.floor(Math.random() * 59)}`,
        totalBlockHours: `${80 + Math.floor(Math.random() * 10)}:${Math.floor(Math.random() * 59)}`,
        totalTAFB: "300:00",
        perDiem: perDiem
      },
      payDetails: [
        { category: "Flight Pay", amount: flightPay, description: "Pay", hours: "75:00" },
        { category: "Per Diem", amount: perDiem, description: "Per Diem", hours: "300:00" },
        { category: "Training", amount: i % 4 === 0 ? 1000 : 0, description: "Training", hours: "5:00" }
      ].filter(d => d.amount > 0),
      flights: [
         { flightNumber: "101", date: `${i + 1}/01/2025`, equip: "B737", origin: "ATL", destination: "LAX", blockTime: "5:00", creditHours: "5:00" },
         { flightNumber: "102", date: `${i + 1}/05/2025`, equip: "B737", origin: "LAX", destination: "JFK", blockTime: "5:00", creditHours: "5:00" },
         { flightNumber: "103", date: `${i + 1}/15/2025`, equip: "B737", origin: "JFK", destination: "LHR", blockTime: "5:00", creditHours: "5:00" }
      ]
    };
  });
};

const TEASER_DATA = generateTeaserData();

const CSVUploader = ({ onFilesSelected }) => {
  const [isDragging, setIsDragging] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const fileInputRef = useRef(null);

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files).filter(f => f.name.endsWith('.csv'));
    const newFiles = [...selectedFiles, ...files];
    setSelectedFiles(newFiles);
    onFilesSelected(newFiles);
  };

  const handleFileInput = (e) => {
    if (e.target.files) {
      const files = Array.from(e.target.files);
      const newFiles = [...selectedFiles, ...files];
      setSelectedFiles(newFiles);
      onFilesSelected(newFiles);
    }
  };

  const removeFile = (index) => {
    const newFiles = selectedFiles.filter((_, i) => i !== index);
    setSelectedFiles(newFiles);
    onFilesSelected(newFiles);
  };

  return (
    <div className="w-full">
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`relative border-2 border-dashed rounded-xl p-8 transition-all duration-200 text-center ${
          isDragging 
            ? 'border-indigo-500 bg-indigo-50/50' 
            : 'border-slate-200 bg-white hover:border-indigo-300'
        }`}
      >
        <input
          type="file"
          multiple
          accept=".csv"
          onChange={handleFileInput}
          className="hidden"
          ref={fileInputRef}
        />
        <div className="flex flex-col items-center gap-3">
          <div className="p-4 bg-indigo-100 rounded-full text-indigo-600">
            <Upload size={32} />
          </div>
          <div>
            <p className="text-lg font-semibold text-slate-800">
              Upload your CSV files
            </p>
            <p className="text-sm text-slate-500 mt-1">
              Drag and drop or <button onClick={() => fileInputRef.current?.click()} className="text-indigo-600 font-medium hover:underline">browse files</button>
            </p>
          </div>
        </div>
      </div>

      {selectedFiles.length > 0 && (
        <div className="mt-6 space-y-3">
          <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wider">
            Selected Files ({selectedFiles.length})
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {selectedFiles.map((file, idx) => (
              <div key={idx} className="flex items-center justify-between p-3 bg-white border border-slate-200 rounded-lg group">
                <div className="flex items-center gap-3 overflow-hidden">
                  <div className="text-indigo-500 shrink-0">
                    <FileText size={20} />
                  </div>
                  <span className="text-sm font-medium text-slate-700 truncate">{file.name}</span>
                </div>
                <button
                  onClick={() => removeFile(idx)}
                  className="p-1 hover:bg-red-50 text-slate-400 hover:text-red-500 rounded-md transition-colors"
                >
                  <X size={16} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

const DataTable = ({ headers, rows, initialRows = 50 }) => {
  const [visibleCount, setVisibleCount] = useState(initialRows);

  useEffect(() => {
    setVisibleCount(initialRows);
  }, [rows.length, initialRows]);

  const displayRows = rows.slice(0, visibleCount);
  const hasMore = rows.length > visibleCount;

  const handleShowMore = () => {
    setVisibleCount(prev => Math.min(prev + 50, rows.length));
  };

  if (rows.length === 0) return null;

  return (
    <div className="w-full flex flex-col gap-4">
      <div className="w-full overflow-x-auto border border-slate-200 rounded-xl shadow-sm bg-white">
        <table className="w-full text-left border-collapse">
          <thead className="bg-slate-50 border-b border-slate-200 sticky top-0 z-10">
            <tr>
              {headers.map((header) => (
                <th key={header} className="px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wider min-w-[100px] whitespace-nowrap bg-slate-50">
                  {header.replace(/([A-Z])/g, ' $1').trim()}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {displayRows.map((row, idx) => (
              <tr key={idx} className="hover:bg-slate-50/50 transition-colors group">
                {headers.map((header) => (
                  <td key={header} className="px-4 py-3 text-sm text-slate-700 whitespace-nowrap">
                    {row[header]?.toString() || '-'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      
      {hasMore && (
        <div className="flex justify-center">
          <button 
            onClick={handleShowMore}
            className="flex items-center gap-2 px-6 py-2 bg-white border border-slate-200 hover:border-indigo-300 hover:text-indigo-600 rounded-full text-sm font-medium shadow-sm transition-all"
          >
            Show More ({rows.length - visibleCount} remaining)
            <ChevronDown size={16} />
          </button>
        </div>
      )}
      
      <div className="text-center text-xs text-slate-400">
        Showing {displayRows.length} of {rows.length} records
      </div>
    </div>
  );
};

const COLORS = [
  '#4F46E5', '#10B981', '#F59E0B', '#EC4899', '#3B82F6', '#8B5CF6', '#6366F1', '#14B8A6',
];

const MONTH_ORDER = {
  'JAN': 0, 'FEB': 1, 'MAR': 2, 'APR': 3, 'MAY': 4, 'JUN': 5,
  'JUL': 6, 'AUG': 7, 'SEP': 8, 'OCT': 9, 'NOV': 10, 'DEC': 11
};

const parseDuration = (durationStr) => {
  if (!durationStr || typeof durationStr !== 'string') return 0;
  const parts = durationStr.split(':');
  if (parts.length !== 2) return 0;
  const hours = parseInt(parts[0], 10);
  const minutes = parseInt(parts[1], 10);
  return hours + (minutes / 60);
};

const formatCurrency = (val) => 
  `$${val.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;

const formatDecimalHours = (val) => 
  `${Math.floor(val)}:${Math.round((val % 1) * 60).toString().padStart(2, '0')}`;

const normalizeCategory = (cat) => {
  const lower = cat.toLowerCase();
  if (lower.includes('per diem') || lower.includes('tafb')) {
    return 'Per Diem';
  }
  return cat;
};

const MetricCard = ({ icon, label, value, subValue, color }) => {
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

const SimplePieChart = ({ data }) => {
  const total = data.reduce((sum, d) => sum + d.value, 0);
  const [hoveredSlice, setHoveredSlice] = useState(null);
  let cumulativePercent = 0;

  const getCoordinatesForPercent = (percent) => {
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
            </g>
          );
        })}
      </svg>
    </div>
  );
};

const PayAnalyticsView = ({ data, hideControls = false, onDownloadCategorySummary }) => {
  const [selectedYear, setSelectedYear] = useState('');

  const availableYears = useMemo(() => {
    const years = new Set();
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

  const filteredData = useMemo(() => {
    if (!selectedYear) return data;
    return data.filter(d => d.summary.period?.includes(selectedYear));
  }, [data, selectedYear]);

  const allCategories = useMemo(() => {
    const cats = new Set();
    filteredData.forEach(statement => {
      statement.payDetails.forEach(detail => {
        const rawCat = detail.category || "Other";
        cats.add(normalizeCategory(rawCat));
      });
    });
    return Array.from(cats).sort();
  }, [filteredData]);

  const chartData = useMemo(() => {
    const rawData = filteredData.map(statement => {
      const breakdown = {};
      let totalAmount = 0;
      let totalHours = 0;
      
      statement.payDetails.forEach(detail => {
        const rawCat = detail.category || "Other";
        const cat = normalizeCategory(rawCat);
        const isPerDiem = cat === 'Per Diem';
        
        if (!breakdown[cat]) breakdown[cat] = { amount: 0, hours: 0 };
        
        breakdown[cat].amount += detail.amount;
        
        const hrs = parseDuration(detail.hours);
        if (!isPerDiem) {
          breakdown[cat].hours += hrs;
          totalHours += hrs;
        }
        
        totalAmount += detail.amount;
      });

      return {
        monthRaw: statement.summary.period,
        monthName: statement.summary.period?.replace(/\d{4}/, '').trim() || '',
        breakdown,
        totalAmount,
        totalHours
      };
    });

    return rawData.sort((a, b) => {
      const idxA = MONTH_ORDER[a.monthName.toUpperCase().substring(0, 3)] ?? 0;
      const idxB = MONTH_ORDER[b.monthName.toUpperCase().substring(0, 3)] ?? 0;
      return idxA - idxB;
    });
  }, [filteredData]);

  const yearTotals = useMemo(() => {
    const totals = {};
    
    filteredData.forEach(statement => {
      statement.payDetails.forEach(detail => {
        const rawCat = detail.category || "Other";
        const cat = normalizeCategory(rawCat);
        const isPerDiem = cat === 'Per Diem';

        if (!totals[cat]) totals[cat] = { amount: 0, hours: 0 };
        totals[cat].amount += detail.amount;
        
        if (!isPerDiem) {
          totals[cat].hours += parseDuration(detail.hours);
        }
      });
    });

    return Object.entries(totals)
      .map(([category, val]) => ({ category, ...val }))
      .sort((a, b) => b.amount - a.amount);
  }, [filteredData]);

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

  const metrics = useMemo(() => {
    const totalPay = filteredData.reduce((sum, d) => sum + (d.summary.totalAmount || 0), 0);
    const totalBlockHrs = filteredData.reduce((sum, d) => sum + parseDuration(d.summary.totalBlockHours), 0);
    const totalCreditHrs = filteredData.reduce((sum, d) => sum + parseDuration(d.summary.totalPayHours), 0);
    
    const uniqueDates = new Set();
    filteredData.forEach(d => d.flights.forEach(f => { if(f.date) uniqueDates.add(f.date); }));
    const totalWorkDays = uniqueDates.size;
    const months = filteredData.length || 1;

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

  const maxVal = Math.max(...chartData.map(d => d.totalAmount)) * 1.15 || 1000;
  const chartHeight = 320;

  return (
    <div className="space-y-6">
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

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard icon={<Wallet />} color="indigo" label={`Gross Pay (${selectedYear})`} value={formatCurrency(metrics.totalPay)} subValue={`Avg: ${formatCurrency(metrics.avgPay)}/mo`} />
        <MetricCard icon={<Clock />} color="emerald" label={`Credit Hours`} value={formatDecimalHours(metrics.totalCreditHrs)} subValue={`Avg: ${formatDecimalHours(metrics.avgCredit)}/mo`} />
        <MetricCard icon={<Plane />} color="blue" label={`Block Hours`} value={formatDecimalHours(metrics.totalBlockHrs)} subValue={`Avg: ${formatDecimalHours(metrics.avgBlock)}/mo`} />
        <MetricCard icon={<Briefcase />} color="amber" label="Work Days" value={metrics.totalWorkDays.toString()} subValue="Days on Duty" />
      </div>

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

      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <div className="flex justify-between items-center mb-10">
          <h3 className="text-lg font-bold text-slate-800">{selectedYear} Monthly Pay Breakdown</h3>
          <div className="text-sm font-medium text-slate-500">
            Total Year: <span className="text-slate-900 font-bold">{formatCurrency(metrics.totalPay)}</span>
          </div>
        </div>
        
        {chartData.length > 0 ? (
          <div className="relative h-[360px] w-full flex items-end justify-between gap-4 px-2 pb-16 border-b border-slate-200">
            <div className="absolute inset-0 pointer-events-none flex flex-col justify-between text-xs text-slate-300 pb-16">
               {[...Array(5)].map((_, i) => <div key={i} className="border-t border-slate-100 w-full h-0"></div>)}
            </div>

            {chartData.map((item, idx) => (
              <div key={idx} className="relative flex-1 flex flex-col justify-end h-full group z-10">
                <div className="opacity-0 group-hover:opacity-100 absolute bottom-1/2 left-1/2 -translate-x-1/2 mb-4 w-52 bg-slate-800 text-white text-xs rounded-lg p-3 shadow-xl pointer-events-none transition-opacity z-20">
                  <div className="font-bold border-b border-slate-600 pb-2 mb-2 text-sm">{item.monthName} {selectedYear}</div>
                  <div className="space-y-1">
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
                             {val.hours > 0 && <div className="text-[9px] text-slate-400">{formatDecimalHours(val.hours)}</div>}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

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
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col">
           <h3 className="text-lg font-bold text-slate-800 mb-6">Total Pay Distribution</h3>
           <div className="flex-1 flex items-center justify-center min-h-[300px]">
             <SimplePieChart data={yearTotals.map((t, i) => {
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

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-lg font-bold text-slate-800">Category Detail Summary</h3>
            {onDownloadCategorySummary && (
              <button 
                onClick={() => onDownloadCategorySummary(standardRows, perDiemRow, subTotals, metrics)}
                className="flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold hover:bg-slate-50 text-slate-600"
              >
                <Download size={14} /> Export CSV
              </button>
            )}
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
                
                <tr className="bg-slate-50/50 border-t-2 border-slate-100">
                   <td className="px-4 py-3 font-bold text-slate-600 italic">Subtotal</td>
                   <td className="px-4 py-3 text-right font-bold text-slate-600">{formatDecimalHours(subTotals.hours)}</td>
                   <td className="px-4 py-3 text-right font-bold text-slate-600">
                     {metrics.totalPay > 0 ? ((subTotals.amount / metrics.totalPay) * 100).toFixed(1) : '0.0'}%
                   </td>
                   <td className="px-4 py-3 text-right font-bold text-slate-600">{formatCurrency(subTotals.amount)}</td>
                </tr>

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

const PASAnalyzerPro = () => {
  const [files, setFiles] = useState([]);
  const [normalizedData, setNormalizedData] = useState(SAMPLE_DATA);
  const [isSampleData, setIsSampleData] = useState(true);
  const [currentProcessingFile, setCurrentProcessingFile] = useState(null);
  const [view, setView] = useState('preview');
  const [previewTab, setPreviewTab] = useState('log');
  const [hideNonFlying, setHideNonFlying] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleFilesSelected = (newFiles) => {
    setFiles(newFiles);
  };

  const handleProcessFiles = async () => {
    setIsProcessing(true);
    const results = [];
    
    try {
      for (const file of files) {
        setCurrentProcessingFile(file.name);
        const rawText = await readFileAsText(file);
        const normalized = await normalizeStatement(rawText);
        results.push(normalized);
      }
      setNormalizedData(results);
      setIsSampleData(false);
      setView('preview');
    } catch (error) {
      console.error("Processing error", error);
      alert("Error processing statements with AI. Please check your connection.");
    } finally {
      setIsProcessing(false);
      setCurrentProcessingFile(null);
    }
  };

  const getMasterFlightLog = () => {
    let allFlights = normalizedData.flatMap(d => d.flights);
    
    if (hideNonFlying) {
      allFlights = allFlights.filter(f => {
        const notes = (f.notes || '').toUpperCase();
        const isDH = notes.includes('DEADHEAD') || notes.includes('SCHED DH');
        const isSick = notes.includes('SICK');
        return !isDH && !isSick;
      });
    }
    
    return allFlights;
  };

  const reset = () => {
    setFiles([]);
    setNormalizedData(SAMPLE_DATA);
    setIsSampleData(true);
    setView('preview');
    setPreviewTab('log');
    setHideNonFlying(false);
  };

  const handleDownloadMaster = () => {
    const flights = getMasterFlightLog();
    if (flights.length > 0) {
      const headers = Object.keys(flights[0]);
      downloadCSV(flights, headers, 'consolidated_flight_log.csv');
    }
  };

  const handleDownloadCategorySummary = (standardRows, perDiemRow, subTotals, metrics) => {
    const rows = [];
    
    standardRows.forEach(row => {
      const percent = metrics.totalPay > 0 ? (row.amount / metrics.totalPay) * 100 : 0;
      rows.push({
        Category: row.category,
        Hours: row.hours > 0 ? formatDecimalHours(row.hours) : '-',
        'Percent Pay': `${percent.toFixed(1)}%`,
        'Total Pay': `$${row.amount.toLocaleString()}`
      });
    });
    
    const subPercent = metrics.totalPay > 0 ? (subTotals.amount / metrics.totalPay) * 100 : 0;
    rows.push({
      Category: 'Subtotal',
      Hours: formatDecimalHours(subTotals.hours),
      'Percent Pay': `${subPercent.toFixed(1)}%`,
      'Total Pay': `$${subTotals.amount.toLocaleString()}`
    });
    
    if (perDiemRow) {
      const perDiemPercent = metrics.totalPay > 0 ? (perDiemRow.amount / metrics.totalPay) * 100 : 0;
      rows.push({
        Category: perDiemRow.category,
        Hours: '-',
        'Percent Pay': `${perDiemPercent.toFixed(1)}%`,
        'Total Pay': `$${perDiemRow.amount.toLocaleString()}`
      });
    }
    
    rows.push({
      Category: 'Total',
      Hours: formatDecimalHours(subTotals.hours),
      'Percent Pay': '100.0%',
      'Total Pay': `$${metrics.totalPay.toLocaleString()}`
    });
    
    downloadCSV(rows, ['Category', 'Hours', 'Percent Pay', 'Total Pay'], 'category_detail_summary.csv');
  };

  const totalPay = normalizedData.reduce((acc, d) => acc + (d.summary.totalAmount || 0), 0);
  const visibleFlights = getMasterFlightLog();
  const totalFlights = visibleFlights.length;

  return (
    <div className="min-h-[600px] bg-slate-50 flex flex-col -m-6 rounded-xl overflow-hidden">
      {isSampleData && (
        <div className="bg-indigo-600 text-white text-xs font-semibold text-center py-1">
          VIEWING SAMPLE DATA - UPLOAD YOUR STATEMENTS TO SEE YOUR OWN ANALYSIS
        </div>
      )}

      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-indigo-600 p-2 rounded-lg text-white">
              <Plane size={20} />
            </div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight italic">Pilot Activity Statement Analysis</h1>
          </div>
          {!isSampleData && normalizedData.length > 0 && (
            <button onClick={reset} className="p-2 text-slate-400 hover:text-red-500 transition-colors" title="Clear Data">
              <Trash2 size={20} />
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 max-w-5xl mx-auto w-full p-4 sm:p-6 lg:p-8">
        <div className="mb-10 flex items-center justify-center gap-4">
          {[
            { id: 'upload', label: 'Upload Statements', icon: Files },
            { id: 'preview', label: 'Dashboard', icon: Combine },
          ].map((step, idx) => (
            <React.Fragment key={step.id}>
              <button 
                onClick={() => setView(step.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition-all ${
                  view === step.id ? 'bg-indigo-600 text-white shadow-lg scale-105' : 'bg-white text-slate-400 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                <step.icon size={16} /> {step.label}
              </button>
              {idx < 1 && <ChevronRight size={16} className="text-slate-300" />}
            </React.Fragment>
          ))}
        </div>

        {view === 'upload' && (
          <div className="space-y-8">
            <div className="text-center max-w-2xl mx-auto">
              <h2 className="text-3xl font-extrabold text-slate-900 mb-3">Pilot Activity Statement Analysis</h2>
              
              <div className="mb-8">
                <p className="text-slate-500 text-lg mb-4">Upload your monthly Pilot Activity Statement to get:</p>
                <ul className="inline-block text-left space-y-3 text-slate-600">
                  <li className="flex items-center gap-3">
                    <CheckCircle2 size={20} className="text-indigo-500" /> 
                    <span className="font-medium">Intelligent summary of your pay</span>
                  </li>
                  <li className="flex items-center gap-3">
                    <CheckCircle2 size={20} className="text-indigo-500" /> 
                    <span className="font-medium">Month to month pay analysis</span>
                  </li>
                  <li className="flex items-center gap-3">
                    <CheckCircle2 size={20} className="text-indigo-500" /> 
                    <span className="font-medium">Downloadable Flight Logbook File</span>
                  </li>
                </ul>
              </div>
              
              <div className="bg-indigo-50/50 border border-indigo-100 rounded-xl p-6 text-left text-sm text-slate-600 mb-8 max-w-xl mx-auto shadow-sm">
                <div className="flex items-center gap-2 mb-3 text-indigo-700 font-bold">
                  <Info size={16} />
                  <h3>Instructions to get your files:</h3>
                </div>
                <ol className="space-y-3 ml-1">
                  <li className="flex gap-3">
                    <span className="flex-shrink-0 flex items-center justify-center w-5 h-5 rounded-full bg-indigo-100 text-indigo-600 text-xs font-bold">1</span>
                    <span>Navigate to: <span className="font-semibold text-slate-800">DeltaNet - My Division - Popular Tools - MyPAS - Pilot Activity Statement</span>.</span>
                  </li>
                  <li className="flex gap-3">
                    <span className="flex-shrink-0 flex items-center justify-center w-5 h-5 rounded-full bg-indigo-100 text-indigo-600 text-xs font-bold">2</span>
                    <span>Select the month(s) you want to process and click <span className="font-semibold text-slate-800">Export</span> to save the files into a single folder.</span>
                  </li>
                  <li className="flex gap-3">
                    <span className="flex-shrink-0 flex items-center justify-center w-5 h-5 rounded-full bg-indigo-100 text-indigo-600 text-xs font-bold">3</span>
                    <span>Drag and drop the set of CSVs below.</span>
                  </li>
                </ol>
                <div className="mt-4 pt-4 border-t border-indigo-100/50 flex items-start gap-2 text-indigo-600">
                  <Clock size={16} className="shrink-0 mt-0.5" />
                  <p className="font-medium text-xs">Please be patient during processing. Each file requires ~20s to analyze. 1 year of files may take ~5 mins.</p>
                </div>
              </div>
            </div>
            
            <CSVUploader onFilesSelected={handleFilesSelected} />
            
            {isProcessing && (
              <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-4 flex items-center gap-4 animate-pulse">
                <Loader2 className="text-indigo-600 animate-spin" size={24} />
                <div className="text-sm font-medium text-indigo-700">
                  AI Normalizing: <span className="font-bold underline">{currentProcessingFile}</span>
                </div>
              </div>
            )}

            <div className="flex justify-center">
              <button
                onClick={handleProcessFiles}
                disabled={files.length === 0 || isProcessing}
                className="px-10 py-4 bg-indigo-600 text-white rounded-xl font-bold text-lg shadow-xl hover:bg-indigo-700 disabled:bg-slate-200 disabled:cursor-not-allowed flex items-center gap-3"
              >
                {isProcessing ? "Processing Data..." : `Compile ${files.length} Statements`}
              </button>
            </div>

            <div className="mt-20 pt-10 border-t border-slate-200">
              <h3 className="text-xl font-bold text-center text-slate-800 mb-8 flex items-center justify-center gap-2">
                 <CheckCircle2 className="text-emerald-500" />
                 Preview: Your Interactive Dashboard
              </h3>
              <div className="bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden pointer-events-none select-none opacity-90 scale-95 origin-top transform transition-transform hover:scale-[0.96] hover:opacity-100"> 
                  <div className="p-4 bg-slate-50 border-b border-slate-100 flex justify-between items-center">
                     <div className="font-bold text-slate-700 text-sm">Sample Output</div>
                     <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Generated from 12 months of data</div>
                  </div>
                  <div className="p-6">
                      <PayAnalyticsView data={TEASER_DATA} hideControls />
                  </div>
              </div>
            </div>
          </div>
        )}

        {view === 'preview' && (
          <div className="space-y-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold text-slate-900">
                  {previewTab === 'log' ? 'Consolidated Flight Log' : 'Pay Summary Analysis'}
                </h2>
                <p className="text-slate-500">
                  {previewTab === 'log' 
                    ? `Consolidated history from ${normalizedData.length} statements.` 
                    : 'Annualized pay breakdown and per diem analysis.'}
                </p>
              </div>
              
              <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-lg">
                <button
                  onClick={() => setPreviewTab('log')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all ${
                    previewTab === 'log' 
                      ? 'bg-white text-indigo-600 shadow-sm' 
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  <Table size={16} /> Flight Log
                </button>
                <button
                  onClick={() => setPreviewTab('pay')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all ${
                    previewTab === 'pay' 
                      ? 'bg-white text-indigo-600 shadow-sm' 
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  <PieChart size={16} /> Pay Summary
                </button>
              </div>
            </div>

            {previewTab === 'log' ? (
              <div>
                 <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                  <MetricCard icon={<Clock />} label="Flight Segments" value={totalFlights} color="indigo" />
                  <MetricCard icon={<Wallet />} label="Total Combined Pay" value={`$${totalPay.toLocaleString()}`} color="emerald" />
                  <MetricCard icon={<CheckCircle2 />} label="Months Audited" value={normalizedData.length} color="amber" />
                </div>
                
                <div className="flex flex-col sm:flex-row justify-between items-center mb-4 gap-4">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setHideNonFlying(!hideNonFlying)}
                      className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold border transition-all ${
                        hideNonFlying 
                          ? 'bg-slate-800 text-white border-slate-800' 
                          : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      {hideNonFlying ? <EyeOff size={14} /> : <Filter size={14} />}
                      {hideNonFlying ? 'Non-Flying Hidden' : 'Hide DH & Sick'}
                    </button>
                  </div>

                  <div className="flex gap-3">
                    <button onClick={handleDownloadMaster} className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-lg text-sm font-semibold hover:bg-slate-50">
                      <Download size={18} /> Export Log
                    </button>
                  </div>
                </div>

                <DataTable 
                  headers={['date', 'flightNumber', 'origin', 'destination', 'equip', 'blockTime', 'notes']} 
                  rows={visibleFlights} 
                />
              </div>
            ) : (
              <div>
                <PayAnalyticsView data={normalizedData} onDownloadCategorySummary={handleDownloadCategorySummary} />
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};

export default PASAnalyzerPro;
