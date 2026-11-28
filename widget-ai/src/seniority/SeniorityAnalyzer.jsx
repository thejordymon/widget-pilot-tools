import React, { useState, useEffect, useRef } from 'react';
import { ViewState, DashboardTab } from './types';
import { seniorityRequest, clearSeniorityModels, uploadSeniorityDataset } from './services/seniorityApi';
import { trackEvent } from '../utils/analytics';
import FileUpload from './components/FileUpload';
import PasscodeGate from './components/PasscodeGate';
import PilotStats from './components/PilotStats';
import UpgradeAnalyzer from './components/UpgradeAnalyzer';
import RetirementAnalysis from './components/RetirementAnalysis';
import AEAnalysis from './components/AEAnalysis';
import AEAwards from './components/AEAwards';
import { Search, Settings, ArrowLeft, LayoutDashboard, ArrowRightLeft, FileBarChart, Loader2 } from 'lucide-react';

const tabs = [
  [DashboardTab.OVERVIEW, 'Overview', LayoutDashboard],
  [DashboardTab.CATEGORY_CHANGE, 'Category Change', ArrowRightLeft],
  [DashboardTab.AE_ANALYSIS, 'AE Analysis', FileBarChart],
  [DashboardTab.AE_AWARDS, 'AE Awards', FileBarChart],
];

export default function SeniorityAnalyzer() {
  const [view, setView] = useState(ViewState.LANDING);
  const [activeTab, setActiveTab] = useState(DashboardTab.OVERVIEW);
  const [searchQuery, setSearchQuery] = useState('');
  const [access, setAccess] = useState(null);
  const [error, setError] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const request = useRef(null);
  const selectedPilot = access?.pilot;
  useEffect(() => {
    const expired = () => {
      setAccess(null); setView(ViewState.LANDING);
      setError('Your access session expired. Please enter your employee ID again.');
    };
    window.addEventListener('seniority-session-expired', expired);
    return () => {
      request.current?.abort();
      request.current = null;
      clearSeniorityModels();
      window.removeEventListener('seniority-session-expired', expired);
    };
  }, []);

  const handleSearch = async event => {
    event.preventDefault();
    const employeeId = searchQuery.trim();
    if (!/^\d{6}$/.test(employeeId)) {
      setError('Please enter a valid 6-digit Employee ID.'); return;
    }
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const timeout = setTimeout(() => controller.abort(), 60000);
    setIsLoading(true); setError(null); setAccess(null); setView(ViewState.LANDING);
    clearSeniorityModels();
    try {
      const result = await seniorityRequest('/access', { employeeId }, { signal: controller.signal });
      if (request.current !== controller) return;
      setAccess(result); setView(ViewState.DASHBOARD); setActiveTab(DashboardTab.OVERVIEW);
      trackEvent('seniority_lookup', { result: 'found' });
    } catch (failure) {
      if (request.current !== controller) return;
      setView(ViewState.LANDING);
      setError(failure.name === 'AbortError'
        ? 'The live data request took too long. Please retry; no backup data is being used.'
        : failure.message);
      if (failure.status === 403) trackEvent('seniority_lookup', { result: 'not_found' });
    } finally {
      clearTimeout(timeout);
      if (request.current === controller) setIsLoading(false);
    }
  };
  const handleDataUpdate = async (pilots, projections, bids, awards) => {
    const inputs = [['pilots', pilots], ['projections', projections], ['bid-data', bids], ['ae-awards', awards]];
    const uploaded = {};
    setIsLoading(true); setError(null);
    try {
      for (const [dataset, csv] of inputs) if (csv?.trim()) {
        await uploadSeniorityDataset(dataset, csv); uploaded[dataset.replaceAll('-', '_')] = true;
      }
      if (Object.keys(uploaded).length) trackEvent('seniority_upload_completed', uploaded);
      // Refresh is performed by the server after every successful upload. Clear
      // the selected pilot so old and newly uploaded results cannot mix.
      setAccess(null); clearSeniorityModels(); setView(ViewState.LANDING);
    } catch (failure) { setError(failure.message); throw failure; }
    finally { setIsLoading(false); }
  };
  const searchField = (
    <input type="text" inputMode="numeric" autoComplete="off" maxLength={6}
      aria-label="Employee ID" placeholder="6-digit Employee ID"
      className="w-full rounded-xl border border-slate-600 bg-slate-700 py-4 pl-12 pr-4 text-lg text-white outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-blue-500"
      value={searchQuery} onChange={event => setSearchQuery(event.target.value)} disabled={isLoading} />
  );
  return (
    <div className="font-sans text-slate-900">
      {error && <div role="alert" className="mx-auto mb-6 max-w-2xl rounded-lg border border-red-200 bg-red-50 p-5 text-red-800">
        <p>{error}</p>
      </div>}
      {view === ViewState.LANDING && <div className="mx-auto mt-8 max-w-xl text-center">
        <h1 className="mb-4 text-4xl font-extrabold tracking-tight">Seniority Analyzer</h1>
        <p className="mb-8 text-lg text-slate-600">
          Enter your 6-digit Employee ID to access your seniority analysis, upgrade projections, and Advance Entitlement information.
        </p>
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-xl">
          <form onSubmit={handleSearch} className="flex flex-col gap-4">
            <div className="relative">
              {searchField}<Search className="absolute left-4 top-5 h-6 w-6 text-slate-400" />
            </div>
            <button type="submit" disabled={isLoading}
              className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 py-4 text-lg font-bold text-white shadow-md hover:bg-blue-700 disabled:opacity-50">
              {isLoading && <Loader2 size={20} className="animate-spin" />}
              {isLoading ? 'Verifying access…' : 'Analyze My Seniority'}
            </button>
          </form>
          <div className="mt-6 flex items-center justify-between text-xs text-slate-400">
            <span>Pilot data loads after your ID is verified.</span>
            <button onClick={() => { setError(null); setView(ViewState.SETTINGS); }} disabled={isLoading}
              className="flex items-center gap-1 hover:text-blue-600" title="Database Management">
              <Settings size={14} />Admin
            </button>
          </div>
        </div>
      </div>}
      {view === ViewState.SETTINGS && <div className="mx-auto mt-4 max-w-2xl">
        <button onClick={() => setView(selectedPilot ? ViewState.DASHBOARD : ViewState.LANDING)}
          className="mb-6 flex items-center text-slate-500 hover:text-blue-600">
          <ArrowLeft size={18} className="mr-1" />Back
        </button>
        {adminUnlocked ? <>
          <h2 className="mb-2 text-2xl font-bold">Database Management</h2>
          <p className="mb-8 text-slate-600">Upload new monthly CSV files to update the central database.</p>
          <FileUpload onDataLoaded={handleDataUpdate} />
        </> : <PasscodeGate onUnlock={() => setAdminUnlocked(true)} />}
      </div>}
      {view === ViewState.DASHBOARD && selectedPilot && <div key={selectedPilot.employeeId}>
        <div className="mb-6 flex flex-col items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:flex-row">
          <div className="flex-1">
            <h2 className="text-lg font-bold">Pilot Dashboard</h2>
            <p className="text-sm text-slate-500">{selectedPilot.name} ({selectedPilot.employeeId}) • {selectedPilot.category}</p>
          </div>
          <form onSubmit={handleSearch} className="flex w-full gap-2 md:w-auto">
            <div className="relative flex-1 md:w-64">
              {searchField}<Search className="absolute left-4 top-5 h-5 w-5 text-slate-400" />
            </div>
            <button type="submit" disabled={isLoading} className="rounded-lg bg-slate-100 px-4 py-2 font-medium text-slate-700">Search</button>
          </form>
        </div>
        <div className="mb-6 flex space-x-1 overflow-x-auto rounded-xl bg-slate-200/50 p-1">
          {tabs.map(([tab, label, Icon]) => {
            const icon = React.createElement(Icon, { size: 16, className: 'mr-2' });
            return <button key={tab} onClick={() => {
            if (activeTab !== tab) trackEvent('seniority_tab_opened', { tab: tab.toLowerCase() });
            setActiveTab(tab);
          }} className={`flex items-center whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium ${
            activeTab === tab ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:bg-white/50'}`}>
            {icon}{label}
          </button>;
          })}
        </div>
        <div className="space-y-6">
          {activeTab === DashboardTab.OVERVIEW && <><PilotStats pilot={selectedPilot} /><RetirementAnalysis /></>}
          {activeTab === DashboardTab.CATEGORY_CHANGE && <UpgradeAnalyzer pilot={selectedPilot} options={access.options} />}
          {activeTab === DashboardTab.AE_ANALYSIS && <AEAnalysis pilot={selectedPilot} />}
          {activeTab === DashboardTab.AE_AWARDS && <AEAwards />}
        </div>
      </div>}
    </div>
  );
}
