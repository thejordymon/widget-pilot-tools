
import React, { useState, useEffect, useRef } from 'react';
import { ViewState, DashboardTab } from './types';
import { dataService } from './services/DataService';
import { isSupabaseConfigured } from './services/supabase';
import { parseAECSV } from './utils/dataProcessor';
import FileUpload from './components/FileUpload';
import PasscodeGate from './components/PasscodeGate';
import PilotStats from './components/PilotStats';
import UpgradeAnalyzer from './components/UpgradeAnalyzer';
import RetirementAnalysis from './components/RetirementAnalysis';
import AEAnalysis from './components/AEAnalysis';
import AEAwards from './components/AEAwards';
import { Search, Settings, ArrowLeft, LayoutDashboard, ArrowRightLeft, FileBarChart, Loader2, ShieldCheck, AlertTriangle } from 'lucide-react';

export default function SeniorityAnalyzer() {
  const [pilots, setPilots] = useState([]);
  const [projectedPilots, setProjectedPilots] = useState([]);
  const [bidData, setBidData] = useState([]);
  const [aeData, setAeData] = useState([]);
  const [projectedAssignments, setProjectedAssignments] = useState([]);
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [normalizingIds, setNormalizingIds] = useState(false);
  const [normalizeResult, setNormalizeResult] = useState(null);
  const [normalizingPilots, setNormalizingPilots] = useState(false);
  const [normalizePilotsResult, setNormalizePilotsResult] = useState(null);
  const [view, setView] = useState(ViewState.LANDING);
  const [activeTab, setActiveTab] = useState(DashboardTab.OVERVIEW);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPilot, setSelectedPilot] = useState(null);
  const [error, setError] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [waitingForData, setWaitingForData] = useState(false);
  const pendingQuery = useRef(null);

  // When data finishes loading, auto-run any pending search
  const normalizeEmpId = (val) => {
    const trimmed = (val || '').trim();
    return /^\d+$/.test(trimmed) ? trimmed.padStart(6, '0') : trimmed;
  };

  useEffect(() => {
    if (!isLoading && waitingForData && pendingQuery.current) {
      setWaitingForData(false);
      const query = normalizeEmpId(pendingQuery.current);
      pendingQuery.current = null;
      const found = pilots.find(p => p.employeeId === query);
      if (found) {
        setSelectedPilot(found);
        setError(null);
        setView(ViewState.DASHBOARD);
        setActiveTab(DashboardTab.OVERVIEW);
      } else {
        setError(`No pilot found with Employee ID "${query}". Please enter a valid 6-digit Employee ID.`);
        setSelectedPilot(null);
      }
    }
  }, [isLoading, waitingForData, pilots]);

  useEffect(() => {
    const initializeData = async () => {
      setIsLoading(true);
      try {
        const [pilotData, projData, bidData, aeData, projAssignments] = await Promise.all([
            dataService.fetchLatestPilots(),
            dataService.fetchLatestProjections(),
            dataService.fetchLatestBidData(),
            dataService.fetchLatestAEData(),
            dataService.fetchProjectedAssignments()
        ]);

        if (pilotData.length > 0) {
            setPilots(pilotData);
            setProjectedPilots(projData);
            setBidData(bidData);
            setAeData(aeData);
            setProjectedAssignments(projAssignments);
        }
      } catch (e) {
        console.error("Error loading data:", e);
        setError("Failed to load application data. Please verify connection or files.");
      } finally {
        setIsLoading(false);
      }
    };

    initializeData();
  }, []);

  const handleDataUpdate = async (csvText, projectionCsvText, bidCsvText, aeCsvText) => {
    setIsLoading(true);
    try {
      if (csvText && csvText.trim().length > 0) {
          await dataService.uploadPilots(csvText);
      }
      if (projectionCsvText && projectionCsvText.trim().length > 0) {
          await dataService.uploadProjections(projectionCsvText);
      }
      if (bidCsvText && bidCsvText.trim().length > 0) {
          await dataService.uploadBidData(bidCsvText);
      }

      let newAeData = [];
      let newProjAssignments = [];

      if (aeCsvText && aeCsvText.trim().length > 0) {
          if (isSupabaseConfigured()) {
              await dataService.uploadAEData(aeCsvText);
              newAeData = await dataService.fetchLatestAEData();
              newProjAssignments = await dataService.fetchProjectedAssignments();
          } else {
              console.log("Parsing AE Data locally...");
              newAeData = parseAECSV(aeCsvText);
          }
      } else {
          newAeData = await dataService.fetchLatestAEData();
          newProjAssignments = await dataService.fetchProjectedAssignments();
      }
      setAeData(newAeData);
      setProjectedAssignments(newProjAssignments);

      const newPilots = await dataService.fetchLatestPilots();
      setPilots(newPilots);

      const newProjections = await dataService.fetchLatestProjections();
      setProjectedPilots(newProjections);

      const newBids = await dataService.fetchLatestBidData();
      setBidData(newBids);

      setView(ViewState.LANDING);
      setError(null);
    } catch (e) {
      console.error(e);
      setError("Failed to process or upload data.");
    } finally {
        setIsLoading(false);
    }
  };

  const handleSearch = (e) => {
    e.preventDefault();
    if (!searchQuery) return;

    if (isLoading) {
      pendingQuery.current = searchQuery.trim();
      setWaitingForData(true);
      return;
    }

    const query = normalizeEmpId(searchQuery);
    const found = pilots.find(p => p.employeeId === query);

    if (found) {
      setSelectedPilot(found);
      setError(null);
      setView(ViewState.DASHBOARD);
      setActiveTab(DashboardTab.OVERVIEW);
    } else {
      setError(`No pilot found with Employee ID "${searchQuery}". Please enter a valid 6-digit Employee ID.`);
      setSelectedPilot(null);
    }
  };

  if (waitingForData) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-slate-500">
        <Loader2 size={48} className="animate-spin text-blue-600 mb-4" />
        <p className="text-lg font-medium">Loading Pilot Data...</p>
        <p className="text-sm text-slate-400 mt-1">Hang tight — we'll search automatically when ready.</p>
      </div>
    );
  }

  return (
    <div className="font-sans text-slate-900">
      {error && (
        <div className="mb-6 bg-red-50 border-l-4 border-red-500 p-4 text-red-700 rounded shadow-sm max-w-2xl mx-auto animate-fade-in">
          <p className="font-medium">Error</p>
          <p className="text-sm">{error}</p>
        </div>
      )}

      {view === ViewState.LANDING && (
        <div className="max-w-xl mx-auto mt-8 text-center animate-fade-in">
          <h1 className="text-4xl font-extrabold text-slate-900 tracking-tight mb-4">
            Seniority Analyzer
          </h1>
          <p className="text-lg text-slate-600 mb-8">
            Enter your 6-digit Employee ID to access your seniority analysis, upgrade projections, and Advance Entitlement information.
          </p>

          <div className="bg-white p-8 rounded-2xl shadow-xl border border-slate-200">
            <form onSubmit={handleSearch} className="flex flex-col gap-4">
              <div className="relative">
                <input
                  type="text"
                  placeholder="6-digit Employee ID (e.g. 054987)"
                  className="w-full pl-12 pr-4 py-4 text-lg bg-slate-700 text-white border border-slate-600 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all placeholder:text-slate-400"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  autoFocus
                />
                <Search className="absolute left-4 top-5 text-slate-400 w-6 h-6" />
              </div>
              <button
                type="submit"
                className="w-full bg-blue-600 hover:bg-blue-700 text-white text-lg py-4 rounded-xl font-bold transition-all shadow-md hover:shadow-lg transform hover:-translate-y-0.5"
              >
                Analyze My Seniority
              </button>
            </form>
            <div className="mt-6 flex items-center justify-between text-xs text-slate-400">
              {isLoading ? (
                <span className="flex items-center gap-1.5 text-blue-500">
                  <Loader2 size={12} className="animate-spin" />
                  Loading pilot data…
                </span>
              ) : (
                <span>
                  {pilots.length > 0
                    ? `${pilots.length.toLocaleString()} pilots loaded`
                    : 'No data loaded.'}
                </span>
              )}
              <button
                onClick={() => setView(ViewState.SETTINGS)}
                className="flex items-center gap-1 text-slate-400 hover:text-blue-600 transition-colors"
                title="Database Management"
              >
                <Settings size={14} />
                <span>Admin</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {view === ViewState.SETTINGS && (
        <div className="max-w-2xl mx-auto mt-4 animate-fade-in">
          <button
            onClick={() => setView(selectedPilot ? ViewState.DASHBOARD : ViewState.LANDING)}
            className="flex items-center text-slate-500 hover:text-blue-600 mb-6 transition-colors"
          >
            <ArrowLeft size={18} className="mr-1" />
            Back
          </button>
          {adminUnlocked ? (
            <>
              <div className="mb-8">
                <h2 className="text-2xl font-bold text-slate-900">Database Management</h2>
                <p className="text-slate-600">Upload new monthly CSV files to update the central database.</p>
              </div>
              <FileUpload onDataLoaded={handleDataUpdate} />

              <div className="mt-10 border-t border-slate-200 pt-8">
                <h3 className="text-lg font-bold text-slate-800 mb-1">Normalize Employee IDs</h3>
                <p className="text-sm text-slate-500 mb-4">
                  One-time fix: pads all employee IDs shorter than 6 digits (e.g. <code className="bg-slate-100 px-1 rounded">88347</code> → <code className="bg-slate-100 px-1 rounded">088347</code>) across the pilots, projections, bid data, and AE awards tables. Run this once to fix any mismatches that prevent AE awards from appearing correctly.
                </p>
                <button
                  onClick={async () => {
                    setNormalizingIds(true);
                    setNormalizeResult(null);
                    try {
                      const result = await dataService.normalizeEmployeeIds();
                      setNormalizeResult({ success: true, ...result });
                    } catch (err) {
                      setNormalizeResult({ success: false, message: err.message });
                    } finally {
                      setNormalizingIds(false);
                    }
                  }}
                  disabled={normalizingIds}
                  className="flex items-center gap-2 bg-amber-600 hover:bg-amber-700 disabled:bg-amber-300 text-white px-5 py-2.5 rounded-lg font-semibold text-sm transition-colors"
                >
                  {normalizingIds ? (
                    <><Loader2 size={16} className="animate-spin" /> Running…</>
                  ) : (
                    <><ShieldCheck size={16} /> Normalize Employee IDs</>
                  )}
                </button>

                {normalizeResult && (
                  <div className={`mt-4 flex items-start gap-2 p-4 rounded-lg border text-sm ${
                    normalizeResult.success
                      ? 'bg-green-50 border-green-200 text-green-800'
                      : 'bg-red-50 border-red-200 text-red-800'
                  }`}>
                    {normalizeResult.success ? (
                      <><ShieldCheck size={16} className="mt-0.5 shrink-0" />
                      <span>Done. Checked {normalizeResult.tablesUpdated} tables and padded <strong>{normalizeResult.idsFixed}</strong> employee ID{normalizeResult.idsFixed !== 1 ? 's' : ''} to 6 digits.</span></>
                    ) : (
                      <><AlertTriangle size={16} className="mt-0.5 shrink-0" />
                      <span>Error: {normalizeResult.message}</span></>
                    )}
                  </div>
                )}
              </div>

              <div className="mt-8 border-t border-slate-200 pt-8">
                <h3 className="text-lg font-bold text-slate-800 mb-1">Fix Pilots Table IDs <span className="ml-2 text-xs font-medium bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">Targeted</span></h3>
                <p className="text-sm text-slate-500 mb-4">
                  Scans every row in the <strong>pilots</strong> table, pads short employee IDs to 6 digits using the row's internal ID (more reliable than the general fix above), then reads each row back to verify the change actually saved. Use this if the general normalize above didn't fully fix the pilots table.
                </p>
                <button
                  onClick={async () => {
                    setNormalizingPilots(true);
                    setNormalizePilotsResult(null);
                    try {
                      const result = await dataService.normalizePilotsTable();
                      setNormalizePilotsResult({ success: true, ...result });
                    } catch (err) {
                      setNormalizePilotsResult({ success: false, message: err.message });
                    } finally {
                      setNormalizingPilots(false);
                    }
                  }}
                  disabled={normalizingPilots}
                  className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white px-5 py-2.5 rounded-lg font-semibold text-sm transition-colors"
                >
                  {normalizingPilots ? (
                    <><Loader2 size={16} className="animate-spin" /> Scanning & fixing pilots…</>
                  ) : (
                    <><ShieldCheck size={16} /> Fix Pilots Table IDs</>
                  )}
                </button>

                {normalizePilotsResult && (
                  <div className={`mt-4 p-4 rounded-lg border text-sm ${
                    normalizePilotsResult.success
                      ? 'bg-green-50 border-green-200 text-green-800'
                      : 'bg-red-50 border-red-200 text-red-800'
                  }`}>
                    {normalizePilotsResult.success ? (
                      <div className="flex items-start gap-2">
                        <ShieldCheck size={16} className="mt-0.5 shrink-0" />
                        <div>
                          <p>Fixed <strong>{normalizePilotsResult.rowsFixed}</strong> row{normalizePilotsResult.rowsFixed !== 1 ? 's' : ''}, verified <strong>{normalizePilotsResult.rowsVerified}</strong> in the pilots table.</p>
                          {normalizePilotsResult.sampleFixed?.length > 0 && (
                            <p className="mt-1 text-xs text-green-700">Sample: {normalizePilotsResult.sampleFixed.join(', ')}</p>
                          )}
                          {normalizePilotsResult.rowsFixed === 0 && (
                            <p className="mt-1 text-xs text-green-700">No short IDs found — pilots table is already fully normalized, or the IDs may be stored as integers (requires a Supabase column type change to TEXT).</p>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start gap-2">
                        <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                        <span>Error: {normalizePilotsResult.message}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          ) : (
            <PasscodeGate onUnlock={() => setAdminUnlocked(true)} />
          )}
        </div>
      )}

      {view === ViewState.DASHBOARD && selectedPilot && (
        <div className="animate-fade-in">
          {/* Dashboard Search Bar */}
          <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 mb-6 flex flex-col md:flex-row gap-4 items-center justify-between">
            <div className="flex-1">
              <h2 className="text-lg font-bold text-slate-800">Pilot Dashboard</h2>
              <p className="text-sm text-slate-500">
                {selectedPilot.name} ({selectedPilot.employeeId}) • {selectedPilot.category}
              </p>
            </div>

            <form onSubmit={handleSearch} className="flex w-full md:w-auto gap-2">
              <div className="relative flex-1 md:w-64">
                <input
                  type="text"
                  placeholder="Search by Employee ID..."
                  className="w-full pl-10 pr-4 py-2 bg-slate-700 text-white border border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all text-sm placeholder:text-slate-400"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                <Search className="absolute left-3 top-2.5 text-slate-400 w-4 h-4" />
              </div>
              <button
                type="submit"
                className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2 rounded-lg font-medium transition-colors text-sm"
              >
                Search
              </button>
              <button
                type="button"
                onClick={() => setView(ViewState.SETTINGS)}
                className="bg-slate-100 hover:bg-slate-200 text-slate-500 px-3 py-2 rounded-lg transition-colors"
                title="Database Management"
              >
                <Settings size={16} />
              </button>
            </form>
          </div>

          {/* Tabs */}
          <div className="flex space-x-1 bg-slate-200/50 p-1 rounded-xl mb-6 overflow-x-auto">
            <button
              onClick={() => setActiveTab(DashboardTab.OVERVIEW)}
              className={`flex items-center px-4 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${
                activeTab === DashboardTab.OVERVIEW
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
              }`}
            >
              <LayoutDashboard size={16} className="mr-2" />
              Overview
            </button>
            <button
              onClick={() => setActiveTab(DashboardTab.CATEGORY_CHANGE)}
              className={`flex items-center px-4 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${
                activeTab === DashboardTab.CATEGORY_CHANGE
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
              }`}
            >
              <ArrowRightLeft size={16} className="mr-2" />
              Category Change
            </button>
            <button
              onClick={() => setActiveTab(DashboardTab.AE_ANALYSIS)}
              className={`flex items-center px-4 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${
                activeTab === DashboardTab.AE_ANALYSIS
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
              }`}
            >
              <FileBarChart size={16} className="mr-2" />
              AE Analysis
            </button>
            <button
              onClick={() => setActiveTab(DashboardTab.AE_AWARDS)}
              className={`flex items-center px-4 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${
                activeTab === DashboardTab.AE_AWARDS
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
              }`}
            >
              <FileBarChart size={16} className="mr-2" />
              AE Awards
            </button>
          </div>

          {/* Tab Content */}
          <div className="space-y-6">
            {activeTab === DashboardTab.OVERVIEW && (
              <div className="animate-fade-in space-y-6">
                <PilotStats
                  pilot={selectedPilot}
                  allPilots={pilots}
                  projectionData={projectedPilots.length > 0 ? projectedPilots : undefined}
                />
                <RetirementAnalysis pilot={selectedPilot} allPilots={pilots} />
              </div>
            )}

            {activeTab === DashboardTab.CATEGORY_CHANGE && (
              <div className="animate-fade-in">
                <UpgradeAnalyzer
                  pilot={selectedPilot}
                  allPilots={pilots}
                  projectionData={projectedPilots.length > 0 ? projectedPilots : undefined}
                  bidData={bidData.length > 0 ? bidData : undefined}
                  projectedAssignments={projectedAssignments}
                />
              </div>
            )}

            {activeTab === DashboardTab.AE_ANALYSIS && (
              <div className="animate-fade-in">
                <AEAnalysis
                  pilot={selectedPilot}
                  allPilots={pilots}
                  projectionData={projectedPilots.length > 0 ? projectedPilots : undefined}
                  bidData={bidData.length > 0 ? bidData : undefined}
                  aeData={aeData.length > 0 ? aeData : undefined}
                  projectedAssignments={projectedAssignments}
                />
              </div>
            )}

            {activeTab === DashboardTab.AE_AWARDS && (
              <div className="animate-fade-in">
                <AEAwards initialAeData={aeData.length > 0 ? aeData : undefined} />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
