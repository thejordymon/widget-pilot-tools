
import React, { useState, useEffect } from 'react';
import { ViewState, DashboardTab } from './types';
import { dataService } from './services/DataService';
import { isSupabaseConfigured } from './services/supabase';
import { parseAECSV } from './utils/dataProcessor';
import FileUpload from './components/FileUpload';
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
  const [view, setView] = useState(ViewState.LANDING);
  const [activeTab, setActiveTab] = useState(DashboardTab.OVERVIEW);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPilot, setSelectedPilot] = useState(null);
  const [error, setError] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  // Load data from DataService on mount
  useEffect(() => {
    const initializeData = async () => {
      setIsLoading(true);
      try {
        console.log("Initializing application data...");
        
        // Parallel fetch for efficiency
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
            console.log(`Loaded ${pilotData.length} pilots, ${projData.length} projections, ${bidData.length} bids, ${aeData.length} AE records, ${projAssignments.length} projected assignments.`);
        } else {
            // Don't set error if we just don't have data yet, user might be setting it up
            // But if we are in LANDING view and have no pilots, we might show a message there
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
      // 1. Upload to DB (or parse locally if no DB config) via Service
      // Note: In a real app, you might separate parsing for UI update vs uploading to background
      
      if (csvText && csvText.trim().length > 0) {
          await dataService.uploadPilots(csvText);
      }
      
      if (projectionCsvText && projectionCsvText.trim().length > 0) {
          await dataService.uploadProjections(projectionCsvText);
      }
      
      if (bidCsvText && bidCsvText.trim().length > 0) {
          await dataService.uploadBidData(bidCsvText);
      }

      // Handle AE Data: If DB is configured, upload and fetch. If not, parse locally.
      let newAeData= [];
      let newProjAssignments= [];
      
      if (aeCsvText && aeCsvText.trim().length > 0) {
          if (isSupabaseConfigured()) {
              await dataService.uploadAEData(aeCsvText);
              newAeData = await dataService.fetchLatestAEData();
              newProjAssignments = await dataService.fetchProjectedAssignments();
          } else {
              console.log("Parsing AE Data locally...");
              newAeData = parseAECSV(aeCsvText);
              // In local mode, we can't use the DB view. 
              // We could simulate it, but for now let's just leave it empty or implement local logic if needed.
              // Given the user specifically asked to use the DB view for performance, local mode might be slower or less accurate.
              // We'll just leave it empty for local mode as the complexity is high.
          }
      } else {
          // No new file, fetch existing
          newAeData = await dataService.fetchLatestAEData();
          newProjAssignments = await dataService.fetchProjectedAssignments();
      }
      setAeData(newAeData);
      setProjectedAssignments(newProjAssignments);

      // 2. Refetch to ensure we have the definitive source of truth and state is sync'd
      // We only refetch what we might have updated, but for simplicity refetch all to ensure consistency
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
    
    // Search by Employee ID only (exact match)
    const query = searchQuery.trim();
    const queryLower = query.toLowerCase();
    const found = pilots.find(p =>
      p.employeeId === query ||
      (p.name && p.name.toLowerCase().includes(queryLower))
    );

    if (found) {
      setSelectedPilot(found);
      setError(null);
      setView(ViewState.DASHBOARD);
      setActiveTab(DashboardTab.OVERVIEW); // Reset to overview on new search
    } else {
      setError(`No pilot found matching "${searchQuery}". Try an employee ID or last name.`);
      setSelectedPilot(null);
    }
  };

  if (isLoading) {
      return (
          <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center text-slate-500">
              <Loader2 size={48} className="animate-spin text-blue-600 mb-4" />
              <p className="text-lg font-medium">Loading Pilot Data...</p>
          </div>
      );
  }

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
      {/* Header */}
      <header className="bg-slate-900 text-white shadow-lg sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div 
            className="flex items-center gap-2 cursor-pointer" 
            onClick={() => {
              setView(ViewState.LANDING);
              setSearchQuery('');
              setSelectedPilot(null);
            }}
          >
            <div className="w-8 h-8 bg-blue-500 rounded-lg flex items-center justify-center font-bold text-white">
              W
            </div>
            <span className="font-bold text-xl tracking-tight">WidgetPilot<span className="text-blue-400">Tools</span></span>
          </div>
          
          <button 
             onClick={() => setView(ViewState.SETTINGS)}
             className="text-slate-300 hover:text-white transition-colors p-2 rounded-full hover:bg-slate-800"
             title="Settings / Data Upload"
           >
             <Settings size={20} />
           </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {error && (
          <div className="mb-6 bg-red-50 border-l-4 border-red-500 p-4 text-red-700 rounded shadow-sm max-w-2xl mx-auto animate-fade-in">
            <p className="font-medium">Error</p>
            <p className="text-sm">{error}</p>
          </div>
        )}

        {view === ViewState.LANDING && (
          <div className="max-w-xl mx-auto mt-20 text-center animate-fade-in">
            <h1 className="text-4xl font-extrabold text-slate-900 tracking-tight mb-4">
              Seniority Analyzer
            </h1>
            <p className="text-lg text-slate-600 mb-8">
              Enter your 6-digit Employee ID to access your seniority analysis and upgrade projections.
            </p>
            
            <div className="bg-white p-8 rounded-2xl shadow-xl border border-slate-200">
               <form onSubmit={handleSearch} className="flex flex-col gap-4">
                 <div className="relative">
                   <input
                     type="text"
                     placeholder="Employee ID (e.g. 003480)"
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
               <div className="mt-6 text-xs text-slate-400">
                 {pilots.length > 0 
                   ? `Database loaded: ${pilots.length.toLocaleString()} pilots.` 
                   : "No data loaded."}
               </div>
            </div>
          </div>
        )}

        {view === ViewState.SETTINGS && (
          <div className="max-w-2xl mx-auto mt-8 animate-fade-in">
            <button 
              onClick={() => setView(selectedPilot ? ViewState.DASHBOARD : ViewState.LANDING)}
              className="flex items-center text-slate-500 hover:text-blue-600 mb-6 transition-colors"
            >
              <ArrowLeft size={18} className="mr-1" />
              Back
            </button>
            <div className="mb-8">
              <h2 className="text-2xl font-bold text-slate-900">Database Management</h2>
              <p className="text-slate-600">Upload new monthly CSV files to update the central database.</p>
            </div>
            <FileUpload onDataLoaded={handleDataUpdate} />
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
                     placeholder="Search another Employee ID..."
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
      </main>
    </div>
  );
}
