
import React, { useState } from 'react';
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
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import CSVUploader from './components/CSVUploader';
import DataTable from './components/DataTable';
import PayAnalyticsView from './components/PayAnalyticsView';
import { NormalizedStatement, FlightSegment } from './types';
import { readFileAsText, downloadCSV } from './utils/csvUtils';
import { normalizeStatement } from './services/normalizationService';

const SAMPLE_DATA: NormalizedStatement[] = [
  {
    summary: { period: "2024 JAN", totalAmount: 18240, totalPayHours: "85:30", totalBlockHours: "82:00", totalTAFB: "300:00", perDiem: 850, blockHoursByType: { "B737": "82:00" } },
    payDetails: [
      { description: "Flight Advance", category: "Advance Pay", amount: 6500, hours: "0:00" },
      { description: "737 Captain Pay", category: "Flight Pay", amount: 9800, hours: "78:00" },
      { description: "Training", category: "Training", amount: 1090, hours: "7:30" },
      { description: "Per Diem Non-Tax", category: "Per Diem", amount: 850, hours: "300:00" }
    ],
    flights: [
      { flightNumber: "1203", date: "01/05/2024", equip: "B737", origin: "ATL", destination: "LAX", departureTime: "12:00", arrivalTime: "14:00", blockTime: "5:10", creditHours: "5:10", notes: "" },
      { flightNumber: "1440", date: "01/06/2024", equip: "B737", origin: "LAX", destination: "JFK", departureTime: "15:00", arrivalTime: "23:00", blockTime: "5:30", creditHours: "5:30", notes: "" }
    ]
  },
  {
    summary: { period: "2024 FEB", totalAmount: 19500, totalPayHours: "90:00", totalBlockHours: "88:00", totalTAFB: "310:00", perDiem: 920, blockHoursByType: { "B737": "40:00", "A321 NEO": "48:00" } },
    payDetails: [
      { description: "Flight Advance", category: "Advance Pay", amount: 6500, hours: "0:00" },
      { description: "737 Captain Pay", category: "Flight Pay", amount: 11200, hours: "85:00" },
      { description: "International Override", category: "Overrides", amount: 880, hours: "5:00" },
      { description: "Per Diem Non-Tax", category: "Per Diem", amount: 920, hours: "310:00" }
    ],
    flights: [
      { flightNumber: "85", date: "02/10/2024", equip: "B737", origin: "JFK", destination: "LHR", departureTime: "18:00", arrivalTime: "06:00", blockTime: "7:00", creditHours: "7:00", notes: "" }
    ]
  },
  {
    summary: { period: "2024 MAR", totalAmount: 16800, totalPayHours: "75:00", totalBlockHours: "72:00", totalTAFB: "250:00", perDiem: 700, blockHoursByType: { "A321 NEO": "72:00" } },
    payDetails: [
      { description: "Flight Advance", category: "Advance Pay", amount: 6500, hours: "0:00" },
      { description: "737 Captain Pay", category: "Flight Pay", amount: 9100, hours: "70:00" },
      { description: "Sick Pay", category: "Sick", amount: 500, hours: "5:00" },
      { description: "Per Diem Non-Tax", category: "Per Diem", amount: 700, hours: "250:00" }
    ],
    flights: [
      { flightNumber: "299", date: "03/12/2024", equip: "B737", origin: "ATL", destination: "MCO", departureTime: "08:00", arrivalTime: "09:30", blockTime: "1:30", creditHours: "1:30", notes: "" }
    ]
  }
];

const generateTeaserData = (): NormalizedStatement[] => {
  const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  return months.map((m, i) => {
    // Generate data that peaks in summer/december to look realistic
    const seasonality = 1 + (Math.sin((i / 11) * Math.PI) * 0.3); // Curve peaking in middle
    const baseAmount = 20000;
    const totalAmount = Math.floor(baseAmount * seasonality + (Math.random() * 4000));
    
    // Distribute amount
    const perDiem = 800 + (Math.random() * 200);
    const flightPay = totalAmount - perDiem - 1000;
    
    // Mock fleet hours
    const blockA = 40 + Math.floor(Math.random() * 20);
    const blockB = 30 + Math.floor(Math.random() * 20);
    const totalBlock = blockA + blockB;

    return {
      summary: {
        period: `2025 ${m}`,
        totalAmount: totalAmount,
        totalPayHours: `${85 + Math.floor(Math.random() * 10)}:${Math.floor(Math.random() * 59)}`,
        totalBlockHours: `${totalBlock}:00`,
        totalTAFB: "300:00",
        perDiem: perDiem,
        blockHoursByType: { "B737": `${blockA}:00`, "A321 NEO": `${blockB}:00` }
      },
      payDetails: [
        { category: "Flight Pay", amount: flightPay, description: "Pay", hours: "75:00" },
        { category: "Per Diem", amount: perDiem, description: "Per Diem", hours: "300:00" },
        { category: "Training", amount: i % 4 === 0 ? 1000 : 0, description: "Training", hours: "5:00" }
      ].filter(d => d.amount > 0),
      flights: [
         // Add minimal flight data for correct day calculation
         { flightNumber: "101", date: `${i + 1}/01/2025`, equip: "B737", origin: "ATL", destination: "LAX", departureTime: "08:00", arrivalTime: "13:00", blockTime: "5:00", creditHours: "5:00" },
         { flightNumber: "102", date: `${i + 1}/05/2025`, equip: "B737", origin: "LAX", destination: "JFK", departureTime: "10:00", arrivalTime: "15:00", blockTime: "5:00", creditHours: "5:00" },
         { flightNumber: "103", date: `${i + 1}/15/2025`, equip: "B737", origin: "JFK", destination: "LHR", departureTime: "18:00", arrivalTime: "23:00", blockTime: "5:00", creditHours: "5:00" }
      ]
    };
  });
};

const TEASER_DATA = generateTeaserData();

const App: React.FC = () => {
  const [files, setFiles] = useState<File[]>([]);
  // Start empty, user must upload
  const [normalizedData, setNormalizedData] = useState<NormalizedStatement[]>([]);
  const [currentProcessingFile, setCurrentProcessingFile] = useState<string | null>(null);
  
  // Default to upload view
  const [view, setView] = useState<'upload' | 'preview'>('upload');
  const [previewTab, setPreviewTab] = useState<'log' | 'pay'>('log');
  
  // Filters & UI States
  const [hideNonFlying, setHideNonFlying] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [showTeaser, setShowTeaser] = useState(false);

  const handleFilesSelected = (newFiles: File[]) => {
    setFiles(newFiles);
  };

  const handleProcessFiles = async () => {
    setIsProcessing(true);
    const results: NormalizedStatement[] = [];
    
    try {
      // Simulate thinking time for 3 seconds
      await new Promise(resolve => setTimeout(resolve, 3000));

      for (const file of files) {
        setCurrentProcessingFile(file.name);
        const rawText = await readFileAsText(file);
        // This is now the local parser, should be near instant
        const normalized = await normalizeStatement(rawText);
        results.push(normalized);
      }
      setNormalizedData(results);
      setView('preview');
    } catch (error) {
      console.error("Processing error", error);
      alert("Error parsing statements. Please check file format.");
    } finally {
      setIsProcessing(false);
      setCurrentProcessingFile(null);
    }
  };

  const getMasterFlightLog = (): FlightSegment[] => {
    let allFlights = normalizedData.flatMap(d => d.flights);
    
    // Filtering logic
    if (hideNonFlying) {
      allFlights = allFlights.filter(f => {
        const notes = (f.notes || '').toUpperCase();
        // Updated filter logic to include any DH notation
        const isDH = notes.includes('DEADHEAD') || notes.includes('SCHED DH') || notes.includes('DH') || notes.includes('SCHED OFFLINE DH');
        const isSick = notes.includes('SICK');
        return !isDH && !isSick;
      });
    }
    
    // Sorting logic: Date DESC, then Departure Time DESC (most recent first)
    return allFlights.sort((a, b) => {
      const dateA = new Date(a.date).getTime();
      const dateB = new Date(b.date).getTime();
      
      if (dateA !== dateB) {
        return dateB - dateA; // Date Descending
      }
      
      // If same date, sort by departure time descending (latest flight first)
      const timeA = a.departureTime || "";
      const timeB = b.departureTime || "";
      return timeB.localeCompare(timeA);
    });
  };

  const reset = () => {
    setFiles([]);
    setNormalizedData([]);
    setView('upload');
    setPreviewTab('log');
    setHideNonFlying(false);
    setShowTeaser(false);
  };

  const handleDownloadMaster = () => {
    const flights = getMasterFlightLog();
    if (flights.length > 0) {
      const headers = Object.keys(flights[0]);
      downloadCSV(flights, headers, 'consolidated_flight_log.csv');
    }
  };

  const totalPay = normalizedData.reduce((acc, d) => acc + (d.summary.totalAmount || 0), 0);
  const visibleFlights = getMasterFlightLog();
  const totalFlights = visibleFlights.length;
  const hasData = normalizedData.length > 0;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-indigo-600 p-2 rounded-lg text-white">
              <Plane size={20} />
            </div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight italic">PAS Analysis and Logbook</h1>
          </div>
          {/* Only show trash if we have data */}
          {hasData && (
            <button onClick={reset} className="p-2 text-slate-400 hover:text-red-500 transition-colors" title="Clear Data">
              <Trash2 size={20} />
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 max-w-5xl mx-auto w-full p-4 sm:p-6 lg:p-8">
        
        {/* Step Indicator */}
        <div className="mb-10 flex items-center justify-center gap-4">
          {[
            { id: 'upload', label: 'PAS Upload', icon: Files },
            { id: 'preview', label: 'Dashboard', icon: Combine },
          ].map((step, idx) => (
            <React.Fragment key={step.id}>
              <button 
                onClick={() => hasData && setView(step.id as any)}
                disabled={step.id === 'preview' && !hasData}
                className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition-all ${
                  view === step.id 
                    ? 'bg-indigo-600 text-white shadow-lg scale-105' 
                    : step.id === 'preview' && !hasData 
                      ? 'bg-slate-50 text-slate-300 cursor-not-allowed border border-slate-100'
                      : 'bg-white text-slate-400 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                <step.icon size={16} /> {step.label}
              </button>
              {idx < 1 && <ChevronRight size={16} className="text-slate-300" />}
            </React.Fragment>
          ))}
        </div>

        {view === 'upload' && (
          <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4">
            <div className="text-center max-w-2xl mx-auto">
              <h2 className="text-3xl font-extrabold text-slate-900 mb-3">Pilot Activity Statement Analysis</h2>
              
              <div className="mb-8">
                <p className="text-slate-500 text-lg mb-4">Upload your monthly PAS to get:</p>
                <ul className="inline-block text-left space-y-3 text-slate-600">
                  <li className="flex items-center gap-3">
                    <CheckCircle2 size={20} className="text-indigo-500" /> 
                    <span className="font-medium">Annual Summary of your pay</span>
                  </li>
                  <li className="flex items-center gap-3">
                    <CheckCircle2 size={20} className="text-indigo-500" /> 
                    <span className="font-medium">Quality of Life Data Metrics</span>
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
                    <span>Navigate to: <span className="font-semibold text-slate-800">DeltaNet → My Division → Popular Tools → MyPAS - Pilot Activity Statement</span>.</span>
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
                  <p className="font-medium text-xs">Files are now processed locally and instantly.</p>
                </div>
              </div>
            </div>
            
            <CSVUploader onFilesSelected={handleFilesSelected} />
            
            {isProcessing && (
              <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-4 flex items-center gap-4 animate-pulse justify-center">
                <Loader2 className="text-indigo-600 animate-spin" size={24} />
                <div className="text-sm font-medium text-indigo-700">
                   {currentProcessingFile ? `Parsing: ${currentProcessingFile}` : "Analyzing Statements..."}
                </div>
              </div>
            )}

            <div className="flex justify-center">
              <button
                onClick={handleProcessFiles}
                disabled={files.length === 0 || isProcessing}
                className="px-10 py-4 bg-indigo-600 text-white rounded-xl font-bold text-lg shadow-xl hover:bg-indigo-700 disabled:bg-slate-200 disabled:cursor-not-allowed flex items-center gap-3 active:scale-95 transition-all"
              >
                {isProcessing ? (
                  <>Processing...</>
                ) : (
                  `Compile ${files.length} Statements`
                )}
              </button>
            </div>

            {/* Accordion Teaser Section */}
            <div className="mt-16 pt-8 border-t border-slate-200">
              <button 
                onClick={() => setShowTeaser(!showTeaser)}
                className="w-full flex items-center justify-between p-4 bg-white border border-slate-200 rounded-xl shadow-sm hover:border-indigo-300 hover:shadow-md transition-all group"
              >
                <div className="flex items-center gap-3">
                   <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg group-hover:bg-indigo-100 transition-colors">
                      <PieChart size={20} />
                   </div>
                   <span className="font-bold text-slate-700 text-lg">Sample Preview: PAS Dashboard</span>
                </div>
                {showTeaser ? <ChevronUp className="text-slate-400" /> : <ChevronDown className="text-slate-400" />}
              </button>

              {showTeaser && (
                <div className="mt-4 animate-in fade-in slide-in-from-top-2">
                   <div className="bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden"> 
                      <div className="p-4 bg-slate-50 border-b border-slate-100 flex justify-between items-center">
                         <div className="font-bold text-slate-700 text-sm">Interactive Preview</div>
                         <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Sample Data</div>
                      </div>
                      <div className="p-6">
                          <PayAnalyticsView data={TEASER_DATA} hideControls />
                      </div>
                   </div>
                </div>
              )}
            </div>
          </div>
        )}

        {view === 'preview' && (
          <div className="space-y-6 animate-in fade-in slide-in-from-right-4">
            {/* View Switching Header */}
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
              <div className="animate-in fade-in">
                {/* Flight Log View */}
                 <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                  <MetricCard icon={<Clock />} label="Flight Segments" value={totalFlights} color="indigo" />
                  <MetricCard icon={<Wallet />} label="Total Combined Pay" value={`$${totalPay.toLocaleString()}`} color="emerald" />
                  <MetricCard icon={<CheckCircle2 />} label="Months Audited" value={normalizedData.length} color="amber" />
                </div>
                
                <div className="flex flex-col sm:flex-row justify-between items-center mb-4 gap-4">
                   {/* Filters */}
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
                  headers={['date', 'flightNumber', 'origin', 'destination', 'equip', 'departureTime', 'arrivalTime', 'blockTime', 'notes']} 
                  rows={visibleFlights as any} 
                />
              </div>
            ) : (
              <div className="animate-in fade-in">
                {/* Pay Analytics View */}
                <PayAnalyticsView data={normalizedData} />
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};

const MetricCard = ({ icon, label, value, color }: any) => (
  <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
    <div className={`p-3 rounded-lg ${color === 'indigo' ? 'bg-indigo-50 text-indigo-600' : color === 'emerald' ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'}`}>
      {React.cloneElement(icon, { size: 24 })}
    </div>
    <div>
      <div className="text-slate-400 text-xs font-bold uppercase tracking-tight">{label}</div>
      <div className="text-2xl font-bold text-slate-800">{value}</div>
    </div>
  </div>
);

export default App;
