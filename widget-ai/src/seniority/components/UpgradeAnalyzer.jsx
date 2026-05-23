
import React, { useState, useMemo, useEffect } from 'react';
import { getSeniorityDistribution, projectUpgrade, estimateHoldingDate, getUniqueValues } from '../utils/dataProcessor';
import { getReservePercentage } from '../utils/reserveData';
import { 
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, 
  Cell, ReferenceLine, ScatterChart, Scatter, ZAxis, Legend 
} from 'recharts';
import { Info, AlertCircle, CheckCircle, TrendingUp, Clock, Lock, Calendar, Zap, ChevronDown } from 'lucide-react';

const UpgradeAnalyzer = ({ pilot, allPilots, projectionData, bidData, projectedAssignments }) => {
  // Filter available options for Upgrade Target
  const uniqueValues = useMemo(() => {
    const { bases, fleets } = getUniqueValues(allPilots);
    
    // Whitelist standard bases (filtering out NBC, INS, SUP, etc.)
    // SLC included as it is a standard domicile
    const ALLOWED_BASES = ['ATL', 'BOS', 'DTW', 'LAX', 'MSP', 'NYC', 'SEA', 'SLC'];
    
    return {
      bases: bases.filter(b => ALLOWED_BASES.includes(b)),
      fleets: fleets.filter(f => /^\d/.test(f)) // Only fleets starting with a number (e.g. 717, 320)
    };
  }, [allPilots]);

  // Initialize state. We use a function to initialize to ensure we check against the filtered values
  // but if the pilot's current base/fleet is valid, we use that.
  const [aeExplainerOpen, setAeExplainerOpen] = useState(false);
  const [scatterInterpretOpen, setScatterInterpretOpen] = useState(false);

  const [targetBase, setTargetBase] = useState(() => {
     // Default to pilot's base if valid, otherwise first available, otherwise ATL
     if (uniqueValues.bases.includes(pilot.base)) return pilot.base;
     return uniqueValues.bases[0] || 'ATL';
  });

  const [targetFleet, setTargetFleet] = useState(() => {
     if (uniqueValues.fleets.includes(pilot.fleet)) return pilot.fleet;
     return uniqueValues.fleets[0] || '320';
  });

  const [targetSeat, setTargetSeat] = useState(pilot.seat === 'B' ? 'A' : pilot.seat); // Default to upgrade if possible
  const [selectedBidPeriod, setSelectedBidPeriod] = useState("");

  // Update selection if pilot changes or data updates and current selection becomes invalid
  useEffect(() => {
      // If the currently selected base is no longer valid (e.g. data reload), reset it
      if (uniqueValues.bases.length > 0 && !uniqueValues.bases.includes(targetBase)) {
          setTargetBase(uniqueValues.bases.includes(pilot.base) ? pilot.base : uniqueValues.bases[0]);
      }
      if (uniqueValues.fleets.length > 0 && !uniqueValues.fleets.includes(targetFleet)) {
          setTargetFleet(uniqueValues.fleets.includes(pilot.fleet) ? pilot.fleet : uniqueValues.fleets[0]);
      }
  }, [uniqueValues, pilot.base, pilot.fleet]); // Removed targetBase/targetFleet from deps to avoid cycles

  // Analyze target category distribution
  const targetCategoryPilots = useMemo(() => 
    allPilots.filter(p => p.base === targetBase && p.fleet === targetFleet && p.seat === targetSeat),
    [allPilots, targetBase, targetFleet, targetSeat]
  );
  
  // Calculate distribution for chart (including user)
  const distribution = useMemo(() => 
    getSeniorityDistribution(targetCategoryPilots, pilot.seniorityNumber, 250),
    [targetCategoryPilots, pilot.seniorityNumber]
  );

  // Calculate Upgrade Projection
  const upgradeProjection = useMemo(() => {
    return projectUpgrade(allPilots, pilot.seniorityNumber, targetBase, targetFleet, targetSeat);
  }, [allPilots, pilot, targetBase, targetFleet, targetSeat]);
  
  // Estimate time to hold if not eligible
  const estimatedHoldDate = useMemo(() => {
     if (!upgradeProjection) return null;
     // If eligible, no wait time
     if (upgradeProjection.isEligible) return new Date();
     
     return estimateHoldingDate(pilot.seniorityNumber, upgradeProjection.juniorSeniorityInGroup, allPilots);
  }, [pilot.seniorityNumber, upgradeProjection, allPilots]);

  // --- AE Early Outlook ---

  // Build pending moves map from AE projected assignments (assignmentChanged only, same as AEAnalysis)
  const aePendingMoves = useMemo(() => {
    const moves = new Map();
    if (!projectedAssignments) return moves;
    projectedAssignments.forEach(a => {
      if (a.assignmentChanged && !a.bypassAward) {
        const id = (() => { const s = a.employeeId ? String(a.employeeId).trim() : ''; return /^\d+$/.test(s) ? s.padStart(6, '0') : s; })();
        moves.set(id, a);
      }
    });
    return moves;
  }, [projectedAssignments]);

  // For the target category, compute the AE-projected composition and find the most junior pilot
  const aeOutlook = useMemo(() => {
    if (!projectedAssignments || projectedAssignments.length === 0) return null;
    if (aePendingMoves.size === 0) return null;

    const normalizeId = (id) => { const s = id ? String(id).trim() : ''; return /^\d+$/.test(s) ? s.padStart(6, '0') : s; };

    let aeJuniorSeniority = 0;
    let pilotCount = 0;

    // Latest award date scoped to moves that touch the target category
    let latestAwardDate = null;

    allPilots.forEach(p => {
      const id = normalizeId(p.employeeId);
      const move = aePendingMoves.get(id);

      // Projected base/fleet/seat: use move's final state if they have a pending move, else current
      const projBase  = move ? move.base  : p.base;
      const projFleet = move ? move.fleet : p.fleet;
      const projSeat  = move ? move.seat  : p.seat;

      const inTargetBefore = p.base === targetBase && p.fleet === targetFleet && p.seat === targetSeat;
      const inTargetAfter  = projBase === targetBase && projFleet === targetFleet && projSeat === targetSeat;

      // Track award date for any move that touches this category (entering or leaving)
      if (move && (inTargetBefore || inTargetAfter) && move.awardDate) {
        const d = new Date(move.awardDate);
        if (!isNaN(d.getTime()) && (!latestAwardDate || d > latestAwardDate)) {
          latestAwardDate = d;
        }
      }

      if (inTargetAfter) {
        pilotCount++;
        if (p.seniorityNumber > aeJuniorSeniority) {
          aeJuniorSeniority = p.seniorityNumber;
        }
      }
    });

    if (pilotCount === 0 || aeJuniorSeniority === 0) return null;

    return { juniorSeniority: aeJuniorSeniority, pilotCount, awardDate: latestAwardDate };
  }, [projectedAssignments, aePendingMoves, allPilots, targetBase, targetFleet, targetSeat]);

  // AE-adjusted estimated hold date using the AE junior seniority
  const aeEstimatedHoldDate = useMemo(() => {
    if (!aeOutlook || !upgradeProjection || upgradeProjection.isEligible) return null;
    return estimateHoldingDate(pilot.seniorityNumber, aeOutlook.juniorSeniority, allPilots);
  }, [aeOutlook, upgradeProjection, pilot.seniorityNumber, allPilots]);

  // Calculate Reserve Cutoffs for Chart Coloring (Moved up to be used by potentialReserveStatus)
  const reserveChartAnalysis = useMemo(() => {
    if (targetCategoryPilots.length === 0) return null;
    
    const resPct = getReservePercentage(targetBase, targetFleet, targetSeat);
    if (resPct === null) return null;

    // Sort to find cutoffs
    const sortedPilots = [...targetCategoryPilots].sort((a, b) => a.seniorityNumber - b.seniorityNumber);
    const total = sortedPilots.length;

    // Thresholds (Percentiles 0.0 to 1.0)
    // Reserve is the bottom chunk
    const reserveThreshold = 1.0 - resPct; 
    
    // Buffer +/- 2.5%
    const greenLimitPct = reserveThreshold - 0.025; 
    const redStartPct = reserveThreshold + 0.025;   

    // Convert to indices
    const greenIndex = Math.floor(total * greenLimitPct);
    const redIndex = Math.floor(total * redStartPct);

    // Safety checks
    const safeGreenIndex = Math.max(0, Math.min(greenIndex, total - 1));
    const safeRedIndex = Math.max(0, Math.min(redIndex, total - 1));

    return {
      resPct,
      greenSeniorityCutoff: sortedPilots[safeGreenIndex].seniorityNumber,
      redSeniorityStart: sortedPilots[safeRedIndex].seniorityNumber
    };
  }, [targetCategoryPilots, targetBase, targetFleet, targetSeat]);

  // Determine potential reserve status in new category (Text prediction)
  const potentialReserveStatus = useMemo(() => {
      if (!upgradeProjection) return null;

      // 1. Check if user is eligible to hold category at all
      if (!upgradeProjection.isEligible) {
          return 'TOO_JUNIOR';
      }

      // 2. If eligible, check where they land relative to reserve cutoffs
      if (reserveChartAnalysis) {
          if (pilot.seniorityNumber <= reserveChartAnalysis.greenSeniorityCutoff) return 'LINE';
          if (pilot.seniorityNumber >= reserveChartAnalysis.redSeniorityStart) return 'RESERVE';
          return 'BUFFER';
      }
      
      // Fallback using simple percentage if chart analysis fails (e.g. no pilots in category)
      const reservePct = getReservePercentage(targetBase, targetFleet, targetSeat);
      if (reservePct !== null) {
          // This is a rough estimation based on list position % if we can't use exact seniority
          const percentile = 1.0 - (upgradeProjection.listPosition / 100); 
          const reserveThreshold = 1 - reservePct;
          
          if (percentile > reserveThreshold + 0.05) return 'RESERVE';
          else if (percentile < reserveThreshold - 0.05) return 'LINE';
          else return 'BUFFER';
      }

      return null;
  }, [upgradeProjection, reserveChartAnalysis, pilot.seniorityNumber, targetBase, targetFleet, targetSeat]);

  // --- Bid Data Processing for Dot Plot ---
  
  // Filter Bid Data to current category
  const categoryBidData = useMemo(() => {
    if (!bidData) return [];
    return bidData.filter(d => 
      d.base === targetBase && 
      d.fleet === targetFleet && 
      d.seat === targetSeat
    );
  }, [bidData, targetBase, targetFleet, targetSeat]);

  // Get unique periods and select default
  const availablePeriods = useMemo(() => {
    const periods = Array.from(new Set(categoryBidData.map(d => d.period)));
    // Sort logic could go here if periods aren't standard, assuming input is roughly chronological
    return periods;
  }, [categoryBidData]);

  // Set default period when category changes
  useEffect(() => {
    if (availablePeriods.length > 0 && !availablePeriods.includes(selectedBidPeriod)) {
      setSelectedBidPeriod(availablePeriods[0]);
    }
  }, [availablePeriods, selectedBidPeriod]);

  // Prepare Chart Data
  const scatterData = useMemo(() => {
    if (!categoryBidData || !selectedBidPeriod) return [];
    
    return categoryBidData
      .filter(d => d.period === selectedBidPeriod)
      .map(d => ({
        seniority: d.seniorityNumber,
        // Map LINE to 1, RES to -1 for separation
        yValue: d.isLineHolder ? 1 : -1,
        status: d.isLineHolder ? 'Line Holder' : 'Reserve',
        vacation: d.hasVacation ? 'Yes' : 'No',
        color: d.isLineHolder ? '#22c55e' : '#ef4444' // Green for Line, Red for Res
      }));
  }, [categoryBidData, selectedBidPeriod]);

  // Helper for Chart colors
  const getBarColor = (entry) => {
    // Priority 1: User's Bin
    if (entry.rangeStart <= pilot.seniorityNumber && entry.rangeEnd > pilot.seniorityNumber) {
       return '#3b82f6'; // Blue for user
    }

    // Priority 2: Reserve Analysis Coloring
    if (reserveChartAnalysis) {
        const midPoint = (entry.rangeStart + entry.rangeEnd) / 2;
        if (midPoint < reserveChartAnalysis.greenSeniorityCutoff) return '#22c55e'; // Green
        if (midPoint > reserveChartAnalysis.redSeniorityStart) return '#ef4444'; // Red
        return '#f97316'; // Orange (Buffer)
    }

    // Default
    return '#cbd5e1'; // Slate 300
  };

  const pilotBinLabel = distribution.find(b => 
    b.rangeStart <= pilot.seniorityNumber && b.rangeEnd > pilot.seniorityNumber
  )?.label;

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
      <div className="flex items-center gap-2 mb-6">
         <div className="bg-blue-100 p-2 rounded-lg text-blue-600">
            <TrendingUp size={24}/>
         </div>
         <div>
            <h3 className="text-lg font-bold text-slate-800">Category & Upgrade Calculator</h3>
            <p className="text-xs text-slate-500">Project your standing in a different seat, fleet, or base.</p>
         </div>
      </div>

      {/* Upgrade Calculator UI */}
      <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 mb-6">
        <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-3">Target Category</h4>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
           <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">Base</label>
              <select 
                value={targetBase} 
                onChange={(e) => setTargetBase(e.target.value)}
                className="w-full p-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              >
                {uniqueValues.bases.map(b => <option key={b} value={b}>{b}</option>)}
              </select>
           </div>
           <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">Fleet</label>
              <select 
                value={targetFleet} 
                onChange={(e) => setTargetFleet(e.target.value)}
                className="w-full p-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              >
                {uniqueValues.fleets.map(f => <option key={f} value={f}>{f}</option>)}
              </select>
           </div>
           <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">Seat</label>
              <select 
                value={targetSeat} 
                onChange={(e) => setTargetSeat(e.target.value)}
                className="w-full p-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              >
                <option value="A">Captain (A)</option>
                <option value="B">First Officer (B)</option>
              </select>
           </div>
        </div>

        {upgradeProjection ? (
            <div className={`bg-white rounded-xl border-l-4 shadow-sm p-5 ${
                upgradeProjection.isEligible ? 'border-green-500' : 'border-amber-400'
            }`}>
               <div className="flex flex-col md:flex-row justify-between md:items-start gap-4">
                  <div>
                      <div className="flex items-center gap-2 mb-1">
                          <span className="text-2xl font-bold text-slate-800">
                             {targetBase} {targetFleet} {targetSeat}
                          </span>
                          {upgradeProjection.categoryExists ? (
                             upgradeProjection.isEligible ? (
                                <span className="bg-green-100 text-green-700 text-xs px-2 py-0.5 rounded font-bold uppercase tracking-wide">Eligible</span>
                             ) : (
                                <span className="bg-amber-100 text-amber-700 text-xs px-2 py-0.5 rounded font-bold uppercase tracking-wide flex items-center gap-1">
                                    <Lock size={10} /> Too Junior
                                </span>
                             )
                          ) : (
                             <span className="bg-slate-100 text-slate-500 text-xs px-2 py-0.5 rounded font-bold uppercase tracking-wide">Inactive</span>
                          )}
                      </div>
                      
                      <div className="text-sm text-slate-500">
                         {upgradeProjection.categoryExists 
                            ? `This category currently has ${upgradeProjection.total - 1} pilots.` 
                            : "This category currently has no pilots."}
                      </div>
                  </div>

                  {upgradeProjection.categoryExists && (
                      <div className="text-right">
                          <div className="text-xs text-slate-400 uppercase font-semibold mb-1">Projected Rank</div>
                          <div className="text-3xl font-bold text-slate-800">
                            #{upgradeProjection.rank} <span className="text-base font-normal text-slate-400">/ {upgradeProjection.total}</span>
                          </div>
                      </div>
                  )}
               </div>
               
               {upgradeProjection.categoryExists && (
                 <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4 border-t border-slate-100 pt-4">
                    
                    {/* Projected Seniority (List Position) */}
                    <div>
                       <div className="text-xs text-slate-500 font-medium mb-1">Projected Seniority</div>
                       <div className="flex items-center gap-2">
                           <div className="text-lg font-bold text-slate-700">
                             {upgradeProjection.isEligible ? `${upgradeProjection.listPosition}%` : "N/A"}
                           </div>
                       </div>
                       {upgradeProjection.isEligible && (
                           <div className="w-full bg-slate-100 h-1.5 rounded-full mt-2">
                               <div 
                                  className={`h-1.5 rounded-full ${upgradeProjection.listPosition < 50 ? 'bg-green-500' : 'bg-amber-400'}`} 
                                  style={{ width: `${upgradeProjection.listPosition}%` }}
                               ></div>
                           </div>
                       )}
                    </div>

                    {/* Reserve Outlook */}
                    <div>
                       <div className="text-xs text-slate-500 font-medium mb-1">Schedule Outlook</div>
                       <div>
                          {potentialReserveStatus === 'LINE' && (
                             <div className="flex items-center text-green-600 font-bold">
                                <CheckCircle size={16} className="mr-1.5" /> Likely Line Holder
                             </div>
                          )}
                          {potentialReserveStatus === 'BUFFER' && (
                             <div className="flex items-center text-amber-600 font-bold">
                                <AlertCircle size={16} className="mr-1.5" /> Borderline Reserve
                             </div>
                          )}
                          {potentialReserveStatus === 'RESERVE' && (
                             <div className="flex items-center text-red-600 font-bold">
                                <AlertCircle size={16} className="mr-1.5" /> Likely Reserve
                             </div>
                          )}
                          {potentialReserveStatus === 'TOO_JUNIOR' && (
                             <div className="flex items-center text-slate-500 font-bold">
                                <Lock size={16} className="mr-1.5" /> Too Junior to Hold
                             </div>
                          )}
                          {!potentialReserveStatus && <span className="text-slate-400 text-sm italic">No Data</span>}
                       </div>
                       <div className="text-[10px] text-slate-400 mt-1">
                          Based on historical reserve % for this category.
                       </div>
                    </div>

                    {/* Eligibility / Timing */}
                    <div>
                       <div className="text-xs text-slate-500 font-medium mb-1">
                          {upgradeProjection.isEligible ? "Status" : "Estimated Hold Date"}
                       </div>
                       {upgradeProjection.isEligible ? (
                           <div className="text-sm font-medium text-slate-600">
                              You are senior enough to hold this position now.
                           </div>
                       ) : (
                           <div>
                              {estimatedHoldDate ? (
                                  <div className="flex items-center text-blue-600 font-bold">
                                     <Clock size={16} className="mr-1.5" />
                                     {estimatedHoldDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}*
                                  </div>
                              ) : (
                                  <div className="text-sm text-slate-400 italic">Projection &gt; 5 years</div>
                              )}
                              
                              <div className="text-[10px] text-slate-400 mt-1">
                                 *Based solely on mandatory retirements
                              </div>
                           </div>
                       )}
                       {upgradeProjection.juniorSeniorityInGroup > 0 && (
                            <div className="text-[10px] text-slate-500 mt-1 border-t border-slate-100 pt-1">
                                Junior Pilot Seniority: <strong>#{upgradeProjection.juniorSeniorityInGroup}</strong>
                            </div>
                       )}
                    </div>
                 </div>
               )}
            </div>
        ) : (
            <div className="text-center p-4 text-slate-400 text-sm italic">
               Select a different category to see projection.
            </div>
        )}
      </div>

      {/* AE Early Outlook Card */}
      {aeOutlook && upgradeProjection && upgradeProjection.categoryExists && (() => {
        const currentJunior = upgradeProjection.juniorSeniorityInGroup;
        const aeJunior = aeOutlook.juniorSeniority;
        const delta = aeJunior - currentJunior;

        // Prefer hold-date comparison when both dates are available; fall back to junior-seniority delta
        let sentimentScore;
        if (!upgradeProjection.isEligible && aeEstimatedHoldDate && estimatedHoldDate) {
          const msDiff = estimatedHoldDate.getTime() - aeEstimatedHoldDate.getTime();
          sentimentScore = msDiff; // positive = AE date is earlier = favorable
        } else {
          sentimentScore = delta; // positive delta = more juniors = favorable
        }

        let sentiment, sentimentLabel, sentimentBg, sentimentText, SentimentIcon;
        if (sentimentScore > 0) {
          sentiment = 'favorable';
          sentimentLabel = 'Favorable';
          sentimentBg = 'bg-green-100';
          sentimentText = 'text-green-700';
          SentimentIcon = CheckCircle;
        } else if (sentimentScore < 0) {
          sentiment = 'unfavorable';
          sentimentLabel = 'Unfavorable';
          sentimentBg = 'bg-red-100';
          sentimentText = 'text-red-700';
          SentimentIcon = AlertCircle;
        } else {
          sentiment = 'neutral';
          sentimentLabel = 'Neutral';
          sentimentBg = 'bg-slate-100';
          sentimentText = 'text-slate-600';
          SentimentIcon = Info;
        }

        return (
          <div className="mb-6 rounded-xl border border-violet-200 bg-violet-50 p-5">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="flex items-center gap-2">
                <div className="bg-violet-100 p-1.5 rounded-lg text-violet-600 shrink-0">
                  <Zap size={16} />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-violet-900">AE Early Outlook</h4>
                  <p className="text-xs text-violet-500">
                    {aeOutlook.awardDate
                      ? `Based on AE awards as of ${aeOutlook.awardDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}`
                      : 'Based on most recent AE award data'}
                  </p>
                </div>
              </div>
              <span className={`flex items-center gap-1 text-xs font-bold px-2 py-1 rounded-full shrink-0 ${sentimentBg} ${sentimentText}`}>
                <SentimentIcon size={12} />
                {sentimentLabel}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="bg-white/70 rounded-lg p-3 border border-violet-100">
                <div className="text-xs text-violet-600 font-medium mb-1">AE Junior Seniority</div>
                <div className="text-xl font-bold text-violet-900">#{aeJunior}</div>
                <div className="text-[10px] text-violet-400 mt-0.5">
                  {delta > 0
                    ? `↓ ${delta} more junior than seniority list`
                    : delta < 0
                    ? `↑ ${Math.abs(delta)} more senior than seniority list`
                    : 'Matches current seniority list'}
                </div>
              </div>
              <div className="bg-white/70 rounded-lg p-3 border border-violet-100">
                <div className="text-xs text-violet-600 font-medium mb-1">AE-Adjusted Hold Date</div>
                {upgradeProjection.isEligible ? (
                  <div className="text-sm font-medium text-violet-700">Eligible now</div>
                ) : aeEstimatedHoldDate ? (
                  <>
                    <div className="text-xl font-bold text-violet-900 flex items-center gap-1">
                      <Clock size={14} className="text-violet-500" />
                      {aeEstimatedHoldDate.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}
                    </div>
                    {estimatedHoldDate && (
                      <div className={`text-[10px] mt-0.5 font-medium ${
                        aeEstimatedHoldDate < estimatedHoldDate ? 'text-green-600' : aeEstimatedHoldDate > estimatedHoldDate ? 'text-red-500' : 'text-slate-400'
                      }`}>
                        {aeEstimatedHoldDate < estimatedHoldDate
                          ? `Earlier than list estimate (${estimatedHoldDate.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })})`
                          : aeEstimatedHoldDate > estimatedHoldDate
                          ? `Later than list estimate (${estimatedHoldDate.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })})`
                          : 'Same as list estimate'}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="text-sm text-violet-400 italic">{'>'} 5 years</div>
                )}
              </div>
            </div>

            <div className="mt-3 pt-3 border-t border-violet-200">
              <button
                onClick={() => setAeExplainerOpen(v => !v)}
                className="flex items-center gap-1 text-[11px] font-semibold text-violet-500 hover:text-violet-700 transition-colors"
              >
                <ChevronDown
                  size={13}
                  className={`transition-transform duration-200 ${aeExplainerOpen ? 'rotate-180' : ''}`}
                />
                What is this?
              </button>
              {aeExplainerOpen && (
                <p className="mt-2 text-[11px] text-violet-400 leading-relaxed">
                  AE (Advance Entitlement) award data reflects pilots who have been awarded a new position but have not yet converted — training may take months. This means the seniority list is a lagging indicator. The AE outlook shows the projected category composition once all current awards are in effect, giving you an earlier read on when you may be able to hold this seat.
                </p>
              )}
            </div>
          </div>
        );
      })()}

      {/* Target Histogram Section */}
      {distribution.length > 0 && (
            <div className="mt-8 mb-10">
              <div className="flex items-center justify-between mb-4">
                <h4 className="text-sm font-bold text-slate-700 flex items-center gap-2">
                  Expected Distribution
                </h4>
                {/* Legend */}
                {reserveChartAnalysis && (
                   <div className="flex items-center gap-3 text-[10px] sm:text-xs">
                      <div className="flex items-center gap-1.5">
                        <div className="w-2.5 h-2.5 rounded-full bg-green-500"></div>
                        <span className="text-slate-500">Line</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <div className="w-2.5 h-2.5 rounded-full bg-orange-500"></div>
                        <span className="text-slate-500">Buffer</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <div className="w-2.5 h-2.5 rounded-full bg-red-500"></div>
                        <span className="text-slate-500">Reserve</span>
                      </div>
                   </div>
                )}
              </div>
              
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={distribution} margin={{ top: 30, right: 30, left: 0, bottom: 0 }}>
                    <XAxis 
                      dataKey="label" 
                      tick={{fontSize: 10, fill: '#64748b'}} 
                      interval="preserveStartEnd"
                      label={{ value: 'Seniority Number', position: 'insideBottom', offset: -5, fontSize: 10, fill: '#94a3b8' }}
                    />
                    <YAxis 
                      hide={false} 
                      tick={{fontSize: 10, fill: '#64748b'}} 
                      width={30}
                    />
                    <Tooltip 
                      cursor={{fill: '#f8fafc'}}
                      content={({ active, payload, label }) => {
                        if (active && payload && payload.length) {
                          const data = payload[0].payload;
                          const isUserBin = data.rangeStart <= pilot.seniorityNumber && data.rangeEnd > pilot.seniorityNumber;
                          return (
                            <div className="bg-slate-800 text-white text-xs p-2 rounded shadow-xl border-slate-700 border">
                              <p className="font-bold mb-1 border-b border-slate-600 pb-1">Seniority {label} - {parseInt(label )+250}</p>
                              <p>Pilots: {payload[0].value}</p>
                              {isUserBin && <p className="text-blue-300 font-bold mt-1">Your projected spot</p>}
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Bar dataKey="count" radius={[2, 2, 0, 0]}>
                      {distribution.map((entry, index) => (
                        <Cell 
                          key={`cell-${index}`} 
                          fill={getBarColor(entry)} 
                          fillOpacity={0.8}
                        />
                      ))}
                    </Bar>
                    {pilotBinLabel && (
                      <ReferenceLine 
                        x={pilotBinLabel} 
                        stroke="#2563eb" 
                        strokeWidth={2}
                        strokeDasharray="3 3"
                        label={{ 
                          value: 'YOU', 
                          position: 'top', 
                          fill: "#2563eb", 
                          fontSize: 10, 
                          fontWeight: 'bold'
                        }} 
                      />
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className="text-[10px] text-slate-400 mt-2 text-center">
                 Distribution of pilots in {targetBase} {targetFleet} {targetSeat} by seniority number.
              </p>
            </div>
      )}

      {/* Historical Bid Data (Scatter Plot) */}
      {scatterData.length > 0 && (
          <div className="mt-8 border-t border-slate-100 pt-8">
             <div className="flex flex-col md:flex-row md:items-center justify-between mb-6 gap-4">
                <div>
                   <h4 className="text-sm font-bold text-slate-700 flex items-center gap-2">
                     Historical Schedule Allocation
                   </h4>
                   <p className="text-xs text-slate-500 mt-1">
                      Real bid data showing Line vs Reserve awards by seniority.
                   </p>
                </div>
                <div>
                   <label className="text-xs font-semibold text-slate-500 mr-2">Bid Period:</label>
                   <select 
                      value={selectedBidPeriod}
                      onChange={(e) => setSelectedBidPeriod(e.target.value)}
                      className="text-sm border border-slate-300 rounded px-2 py-1 bg-white outline-none focus:border-blue-500"
                   >
                      {availablePeriods.map(p => (
                         <option key={p} value={p}>{p}</option>
                      ))}
                   </select>
                </div>
             </div>

             <div className="h-64 w-full bg-slate-50/50 rounded-lg border border-slate-100 p-2">
                <ResponsiveContainer width="100%" height="100%">
                   <ScatterChart margin={{ top: 30, right: 20, bottom: 20, left: 10 }}>
                      <XAxis 
                         type="number" 
                         dataKey="seniority" 
                         name="Seniority" 
                         tick={{fontSize: 10, fill: '#64748b'}}
                         label={{ value: 'Seniority Number', position: 'insideBottom', offset: -10, fontSize: 10, fill: '#94a3b8' }}
                         domain={['auto', 'auto']}
                      />
                      <YAxis 
                         type="number" 
                         dataKey="yValue" 
                         name="Status" 
                         tick={false} 
                         width={60}
                         domain={[-2, 2]}
                         label={undefined}
                      />
                      <ZAxis type="number" range={[50, 50]} />
                      <Tooltip 
                         cursor={{ strokeDasharray: '3 3' }} 
                         content={({ active, payload }) => {
                            if (active && payload && payload.length) {
                               const data = payload[0].payload;
                               return (
                                  <div className="bg-white p-2 border border-slate-200 shadow-lg rounded text-xs">
                                     <div className="font-bold mb-1">Seniority: {data.seniority}</div>
                                     <div className={`font-semibold ${data.yValue === 1 ? 'text-green-600' : 'text-red-500'}`}>
                                        {data.status}
                                     </div>
                                     <div className="text-slate-500 mt-1">
                                        Vacation: {data.vacation}
                                     </div>
                                  </div>
                               );
                            }
                            return null;
                         }}
                      />
                      <ReferenceLine 
                          y={0} 
                          stroke="#e2e8f0" 
                          strokeDasharray="3 3"
                      />
                      <ReferenceLine 
                          x={pilot.seniorityNumber} 
                          stroke="#2563eb" 
                          strokeWidth={2}
                          strokeDasharray="3 3"
                          label={{ 
                            value: 'YOU', 
                            position: 'top', 
                            fill: "#2563eb", 
                            fontSize: 10, 
                            fontWeight: 'bold' 
                          }}
                      />
                      {/* Custom Labels for Y-Axis Sections */}
                      <ReferenceLine y={1.5} stroke="none" label={{ value: "LINE HOLDER", fill: '#16a34a', fontSize: 10, fontWeight: 'bold', position: 'left' }} />
                      <ReferenceLine y={-1.5} stroke="none" label={{ value: "RESERVE", fill: '#ef4444', fontSize: 10, fontWeight: 'bold', position: 'left' }} />

                      <Scatter name="Pilots" data={scatterData} fill="#8884d8">
                         {scatterData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                         ))}
                      </Scatter>
                   </ScatterChart>
                </ResponsiveContainer>
             </div>
             <div className="flex justify-center gap-6 mt-2 text-[10px] text-slate-500">
                <div className="flex items-center gap-1.5">
                   <div className="w-2 h-2 rounded-full bg-green-500"></div>
                   <span>Line Holder</span>
                </div>
                <div className="flex items-center gap-1.5">
                   <div className="w-2 h-2 rounded-full bg-red-500"></div>
                   <span>Reserve</span>
                </div>
             </div>

             <div className="mt-4 border-t border-slate-100 pt-3">
                <button
                   onClick={() => setScatterInterpretOpen(v => !v)}
                   className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-700 transition-colors"
                >
                   <ChevronDown
                      size={13}
                      className={`transition-transform duration-200 ${scatterInterpretOpen ? 'rotate-180' : ''}`}
                   />
                   How to interpret this data
                </button>
                {scatterInterpretOpen && (
                   <ul className="mt-3 list-disc pl-5 space-y-1 text-xs text-slate-600">
                      <li>
                         Visualizes historical seniority "bypassing" where senior pilots may intentionally bid Reserve.
                      </li>
                      <li>
                         When this occurs, lines will be awarded more junior than expected; i.e. even if you are 100% in category, it may be possible to hold a line when traditionally, you would not expect to.
                      </li>
                      <li>
                         Vacation can impact bidding as well:
                         <ol className="list-decimal pl-5 mt-1 space-y-1">
                            <li>A pilot may elect reserve during a vacation month due to the higher guarantee received.</li>
                            <li>Vacation credit may allow a junior pilot to hold a line when otherwise they would be reserve.</li>
                            <li>Seasonality, such as the holidays, often changes bidding strategies. e.g. a more senior pilot may bid reserve only in December to hold Christmas off when they otherwise would not as a line holder.</li>
                         </ol>
                      </li>
                   </ul>
                )}
             </div>
          </div>
      )}
    </div>
  );
};

export default UpgradeAnalyzer;
