import React, { useState } from 'react';
import {
  Files,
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
} from 'lucide-react';
import CSVUploader from './CSVUploader';
import DataTable from './DataTable';
import PayAnalyticsView from './PayAnalyticsView';
import { readFileAsText, downloadCSV } from './csvUtils';
import { normalizeStatement } from './normalizationService';
import { trackEvent } from '../utils/analytics';

const PASAnalyzer = ({ onBack }) => {
  const [files, setFiles] = useState([]);
  const [normalizedData, setNormalizedData] = useState([]);
  const [currentProcessingFile, setCurrentProcessingFile] = useState(null);

  const [view, setView] = useState('upload');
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
      await new Promise(resolve => setTimeout(resolve, 3000));

      for (const file of files) {
        setCurrentProcessingFile(file.name);
        const rawText = await readFileAsText(file);
        const normalized = await normalizeStatement(rawText);
        results.push(normalized);
      }
      setNormalizedData(results);
      setView('preview');
      if (results.length > 0) trackEvent('pas_analysis_completed', { file_count: results.length });
    } catch (error) {
      console.error("Processing error", error);
      alert("Error parsing statements. Please check file format.");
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
        const isDH = notes.includes('DEADHEAD') || notes.includes('SCHED DH') || notes.includes('DH') || notes.includes('SCHED OFFLINE DH');
        const isSick = notes.includes('SICK');
        return !isDH && !isSick;
      });
    }

    return allFlights.sort((a, b) => {
      const dateA = new Date(a.date).getTime();
      const dateB = new Date(b.date).getTime();
      if (dateA !== dateB) return dateB - dateA;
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
  };

  const handleDownloadMaster = () => {
    const flights = getMasterFlightLog();
    if (flights.length > 0) {
      const headers = Object.keys(flights[0]);
      downloadCSV(flights, headers, 'consolidated_flight_log.csv');
      trackEvent('pas_flight_log_downloaded');
    }
  };

  const totalPay = normalizedData.reduce((acc, d) => acc + (d.summary.totalAmount || 0), 0);
  const visibleFlights = getMasterFlightLog();
  const totalFlights = visibleFlights.length;
  const hasData = normalizedData.length > 0;

  return (
    <div className="space-y-6">

      {/* Hero Header */}
      <div className="bg-blue-600 p-6 text-white rounded-xl">
        <h2 className="text-xl font-semibold flex items-center gap-2">
          <Files className="w-6 h-6" />
          PAS Analysis &amp; Logbook
        </h2>
        <p className="text-blue-100 text-sm mt-1">
          Upload monthly Pilot Activity Statements for pay analytics and a consolidated flight logbook.
        </p>
      </div>

      {/* Tab Bar */}
      <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg w-fit">
        <button
          onClick={() => setView('upload')}
          className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all ${
            view === 'upload'
              ? 'bg-white text-blue-600 shadow-sm'
              : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <Files size={16} /> Upload
        </button>
        <button
          onClick={() => hasData && setView('preview')}
          disabled={!hasData}
          className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all ${
            view === 'preview'
              ? 'bg-white text-blue-600 shadow-sm'
              : !hasData
                ? 'text-slate-300 cursor-not-allowed'
                : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <Combine size={16} /> Dashboard
        </button>
      </div>

      {/* Upload View */}
      {view === 'upload' && (
        <div className="space-y-6">
          <div className="bg-blue-50 border border-blue-100 rounded-xl p-6 text-sm text-slate-600">
            <div className="flex items-center gap-2 mb-3 text-blue-700 font-bold">
              <Info size={16} />
              <h3>How to get your files</h3>
            </div>
            <ol className="space-y-3 ml-1">
              <li className="flex gap-3">
                <span className="flex-shrink-0 flex items-center justify-center w-5 h-5 rounded-full bg-blue-100 text-blue-600 text-xs font-bold">1</span>
                <span>Navigate to: <span className="font-semibold text-slate-800">DeltaNet → My Division → Popular Tools → MyPAS → Pilot Activity Statement</span></span>
              </li>
              <li className="flex gap-3">
                <span className="flex-shrink-0 flex items-center justify-center w-5 h-5 rounded-full bg-blue-100 text-blue-600 text-xs font-bold">2</span>
                <span>Select the months you want, then click <span className="font-semibold text-slate-800">Export</span> to save the CSV files.</span>
              </li>
              <li className="flex gap-3">
                <span className="flex-shrink-0 flex items-center justify-center w-5 h-5 rounded-full bg-blue-100 text-blue-600 text-xs font-bold">3</span>
                <span>Drag and drop the CSV files below.</span>
              </li>
            </ol>
            <div className="mt-4 pt-4 border-t border-blue-100 flex items-start gap-2 text-blue-600">
              <Clock size={14} className="shrink-0 mt-0.5" />
              <p className="text-xs font-medium">Files are processed locally — nothing is uploaded to any server.</p>
            </div>
          </div>

          <CSVUploader onFilesSelected={handleFilesSelected} />

          {isProcessing && (
            <div className="bg-blue-50 border border-blue-100 rounded-xl p-4 flex items-center gap-4 justify-center animate-pulse">
              <Loader2 className="text-blue-600 animate-spin" size={24} />
              <div className="text-sm font-medium text-blue-700">
                {currentProcessingFile ? `Parsing: ${currentProcessingFile}` : "Analyzing Statements..."}
              </div>
            </div>
          )}

          <div className="flex justify-center">
            <button
              onClick={handleProcessFiles}
              disabled={files.length === 0 || isProcessing}
              className="px-10 py-4 bg-blue-600 text-white rounded-xl font-bold text-lg shadow-lg hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed flex items-center gap-3 active:scale-95 transition-all"
            >
              {isProcessing
                ? <>Processing...</>
                : `Compile ${files.length} Statement${files.length !== 1 ? 's' : ''}`}
            </button>
          </div>
        </div>
      )}

      {/* Dashboard View */}
      {view === 'preview' && (
        <div className="space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-slate-900">
                {previewTab === 'log' ? 'Consolidated Flight Log' : 'Pay Summary Analysis'}
              </h2>
              <p className="text-slate-500">
                {previewTab === 'log'
                  ? `Consolidated history from ${normalizedData.length} statement${normalizedData.length !== 1 ? 's' : ''}.`
                  : 'Annualized pay breakdown and per diem analysis.'}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
                <button
                  onClick={() => setPreviewTab('log')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all ${
                    previewTab === 'log'
                      ? 'bg-white text-blue-600 shadow-sm'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  <Table size={16} /> Flight Log
                </button>
                <button
                  onClick={() => setPreviewTab('pay')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all ${
                    previewTab === 'pay'
                      ? 'bg-white text-blue-600 shadow-sm'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  <PieChart size={16} /> Pay Summary
                </button>
              </div>
              <button
                onClick={reset}
                className="p-2 text-slate-400 hover:text-red-500 rounded-lg hover:bg-red-50 transition-colors"
                title="Clear Data"
              >
                <Trash2 size={20} />
              </button>
            </div>
          </div>

          {previewTab === 'log' ? (
            <div className="animate-in fade-in">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                <MetricCard icon={<Clock />} label="Flight Segments" value={totalFlights} color="blue" />
                <MetricCard icon={<Wallet />} label="Total Combined Pay" value={`$${totalPay.toLocaleString()}`} color="emerald" />
                <MetricCard icon={<CheckCircle2 />} label="Months Audited" value={normalizedData.length} color="amber" />
              </div>

              <div className="flex flex-col sm:flex-row justify-between items-center mb-4 gap-4">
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
                <button
                  onClick={handleDownloadMaster}
                  className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-lg text-sm font-semibold hover:bg-slate-50"
                >
                  <Download size={18} /> Export Log
                </button>
              </div>

              <DataTable
                headers={['date', 'flightNumber', 'origin', 'destination', 'equip', 'departureTime', 'arrivalTime', 'blockTime', 'notes']}
                rows={visibleFlights}
              />
            </div>
          ) : (
            <div className="animate-in fade-in">
              <PayAnalyticsView data={normalizedData} />
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const MetricCard = ({ icon, label, value, color }) => (
  <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
    <div className={`p-3 rounded-lg ${
      color === 'blue' ? 'bg-blue-50 text-blue-600' :
      color === 'emerald' ? 'bg-emerald-50 text-emerald-600' :
      'bg-amber-50 text-amber-600'
    }`}>
      {React.cloneElement(icon, { size: 24 })}
    </div>
    <div>
      <div className="text-slate-400 text-xs font-bold uppercase tracking-tight">{label}</div>
      <div className="text-2xl font-bold text-slate-800">{value}</div>
    </div>
  </div>
);

export default PASAnalyzer;
