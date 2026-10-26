
import React, { useState, useCallback, useEffect, useRef } from 'react';
import { ViewState, DashboardTab } from './types';
import { dataService } from './services/DataService';
import { trackEvent } from '../utils/analytics';
import FileUpload from './components/FileUpload';
import PasscodeGate from './components/PasscodeGate';
import PilotStats from './components/PilotStats';
import UpgradeAnalyzer from './components/UpgradeAnalyzer';
import RetirementAnalysis from './components/RetirementAnalysis';
import AEAnalysis from './components/AEAnalysis';
import AEAwards from './components/AEAwards';
import { Search, Settings, ArrowLeft, LayoutDashboard, ArrowRightLeft, FileBarChart, Loader2 } from 'lucide-react';

export default function SeniorityAnalyzer() {
  const [pilots, setPilots] = useState([]);
  const [projectedPilots, setProjectedPilots] = useState([]);
  const [bidData, setBidData] = useState([]);
  const [aeData, setAeData] = useState([]);
  const [projectedAssignments, setProjectedAssignments] = useState([]);
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [view, setView] = useState(ViewState.LANDING);
  const [activeTab, setActiveTab] = useState(DashboardTab.OVERVIEW);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPilot, setSelectedPilot] = useState(null);
  const [error, setError] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [waitingForData, setWaitingForData] = useState(false);
  const pendingQuery = useRef(null);
  const loadRequest = useRef(0);

  // When data finishes loading, auto-run any pending search
  const normalizeEmpId = (val) => {
    const trimmed = (val || '').trim();
    return /^\d+$/.test(trimmed) ? trimmed.padStart(6, '0') : trimmed;
  };

  const selectTab = (tab) => {
    if (activeTab !== tab) trackEvent('seniority_tab_opened', { tab: tab.toLowerCase() });
    setActiveTab(tab);
  };

  useEffect(() => {
    if (!isLoading && !loadError && waitingForData && pendingQuery.current) {
      setWaitingForData(false);
      const query = normalizeEmpId(pendingQuery.current);
      pendingQuery.current = null;
      const found = pilots.find(p => p.employeeId === query);
      trackEvent('seniority_lookup', { result: found ? 'found' : 'not_found' });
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
  }, [isLoading, loadError, waitingForData, pilots]);

  const loadData = useCallback(async () => {
      const request = ++loadRequest.current;
      setIsLoading(true);
      setLoadError(null);
      try {
        const [pilotData, projData, bidData, aeData, projAssignments] = await Promise.all([
            dataService.fetchLatestPilots(),
            dataService.fetchLatestProjections(),
            dataService.fetchLatestBidData(),
            dataService.fetchLatestAEData(),
            dataService.fetchProjectedAssignments()
        ]);

        if (request !== loadRequest.current) return false;
        if (pilotData.length > 0) {
            setPilots(pilotData);
            setProjectedPilots(projData);
            setBidData(bidData);
            setAeData(aeData);
            setProjectedAssignments(projAssignments);
        }
        return true;
      } catch (e) {
        if (request !== loadRequest.current) return false;
        console.error("Error loading data:", e);
        setPilots([]);
        setProjectedPilots([]);
        setBidData([]);
        setAeData([]);
        setProjectedAssignments([]);
        setSelectedPilot(null);
        setWaitingForData(false);
        pendingQuery.current = null;
        setError(null);
        setView(current => current === ViewState.SETTINGS ? current : ViewState.LANDING);
        setLoadError("We couldn't load the live seniority data from Supabase. No backup or sample data is being used. Check your connection and retry.");
        return false;
      } finally {
        if (request === loadRequest.current) setIsLoading(false);
      }
  }, []);

  useEffect(() => {
    loadData();
    return () => { loadRequest.current += 1; };
  }, [loadData]);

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

      if (aeCsvText && aeCsvText.trim().length > 0) {
          await dataService.uploadAEData(aeCsvText);
      }
      // Refresh all datasets together, never display a partially refreshed mix.
      if (!await loadData()) return;

      const uploaded = {
        pilots: Boolean(csvText?.trim()),
        projections: Boolean(projectionCsvText?.trim()),
        bid_data: Boolean(bidCsvText?.trim()),
        ae_awards: Boolean(aeCsvText?.trim())
      };
      if (Object.values(uploaded).some(Boolean)) {
        trackEvent('seniority_upload_completed', uploaded);
      }
      setView(ViewState.LANDING);
      setError(null);
    } catch (e) {
      console.error(e);
      setError(e.message || "Failed to process or upload data.");
    } finally {
        setIsLoading(false);
    }
  };

  const handleSearch = (e) => {
    e.preventDefault();
    if (loadError) return;
    if (!searchQuery) return;

    if (isLoading) {
      pendingQuery.current = searchQuery.trim();
      setWaitingForData(true);
      return;
    }

    const query = normalizeEmpId(searchQuery);
    const found = pilots.find(p => p.employeeId === query);
    trackEvent('seniority_lookup', { result: found ? 'found' : 'not_found' });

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
      {loadError && (
        <div role="alert" className="mb-6 max-w-2xl mx-auto rounded-lg border border-red-200 bg-red-50 p-5 text-red-800">
          <h2 className="font-semibold">Live data unavailable</h2>
          <p className="mt-2 text-sm leading-6">{loadError}</p>
          <button type="button" onClick={loadData} disabled={isLoading}
            className="mt-4 rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50">
            Retry live data
          </button>
        </div>
      )}
      {error && (
        <div className="mb-6 bg-red-50 border-l-4 border-red-500 p-4 text-red-700 rounded shadow-sm max-w-2xl mx-auto animate-fade-in">
          <p className="font-medium">Error</p>
          <p className="text-sm">{error}</p>
          <button
            onClick={() => { setError(null); setView(ViewState.LANDING); setSearchQuery(''); }}
            className="mt-3 flex items-center gap-1 text-sm font-medium text-red-600 hover:text-red-800 transition-colors"
          >
            <ArrowLeft size={14} />
            Back to search
          </button>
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
                disabled={Boolean(loadError)}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white text-lg py-4 rounded-xl font-bold transition-all shadow-md hover:shadow-lg transform hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed"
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
            </form>
          </div>

          {/* Tabs */}
          <div className="flex space-x-1 bg-slate-200/50 p-1 rounded-xl mb-6 overflow-x-auto">
            <button
              onClick={() => selectTab(DashboardTab.OVERVIEW)}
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
              onClick={() => selectTab(DashboardTab.CATEGORY_CHANGE)}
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
              onClick={() => selectTab(DashboardTab.AE_ANALYSIS)}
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
              onClick={() => selectTab(DashboardTab.AE_AWARDS)}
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
                  projectedAssignments={projectedAssignments.length > 0 ? projectedAssignments : undefined}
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
