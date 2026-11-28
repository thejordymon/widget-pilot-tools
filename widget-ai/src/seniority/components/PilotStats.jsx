
import React from 'react';
import { useSeniorityAnalysis } from '../services/seniorityApi';
import AnalysisState from './AnalysisState';
import { getSeniorityDistribution } from '../utils/dataProcessor';
import { getReservePercentage } from '../utils/reserveData';
import { ArrowRight, Info } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, ReferenceLine } from 'recharts';

const fmtMonthYear = (date) =>
  date ? date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : null;

// Shared pure calculation export is compiled separately for the Node server.
// eslint-disable-next-line react-refresh/only-export-components
export const calculatePilotStats = ({ pilot, allPilots, projectedAssignments }) => {
  const derive = fn => fn();
  // Calculate standings
  const categoryPilots = derive(() => {
    return allPilots.filter(p => p.base === pilot.base && p.fleet === pilot.fleet && p.seat === pilot.seat)
      .sort((a, b) => a.seniorityNumber - b.seniorityNumber);
  }, [allPilots, pilot]);

  const categoryRank = categoryPilots.findIndex(p => p.employeeId === pilot.employeeId) + 1;
  const categoryTotal = categoryPilots.length;
  
  // List Position %: Rank 75 of 100 = 75%.
  const listPositionPercentage = Math.round((categoryRank / categoryTotal) * 100);
  
  // Senior To %: Rank 75 of 100 = Senior to 25%.
  const seniorToPercentage = Math.round(((categoryTotal - categoryRank) / categoryTotal) * 100);
  
  // Overall Seniority %: Rank / Total * 100
  const overallPositionPercentage = Math.round((pilot.seniorityNumber / allPilots.length) * 100);

  // Calculate Retirements above
  const retirementsAhead = derive(() => {
    const now = new Date();
    const oneYearFromNow = new Date(now);
    oneYearFromNow.setFullYear(now.getFullYear() + 1);
    return allPilots.filter(p =>
      p.seniorityNumber < pilot.seniorityNumber &&
      p.retireDate &&
      p.retireDate >= now &&
      p.retireDate <= oneYearFromNow
    ).length;
  }, [allPilots, pilot.seniorityNumber]);


  // AE Impact for Overview card
  const aeImpact = derive(() => {
    if (!projectedAssignments || projectedAssignments.length === 0 || !allPilots || allPilots.length === 0) return null;

    const normalizeId = (id) => { const s = id ? String(id).trim() : ''; return /^\d+$/.test(s) ? s.padStart(6, '0') : s; };
    const cleanCat = (cat) => {
      if (!cat) return 'Unknown';
      const u = cat.toUpperCase().replace(/\s+/g, '');
      if (u === 'NBCNEWB' || /^\d{2}[A-Z]{3}\d/.test(u)) return 'New Hire';
      if (u.startsWith('NBC')) return 'Leave of Absence';
      return cat;
    };

    const myId = normalizeId(pilot.employeeId);

    // Build pending moves map
    const pendingMoves = new Map();
    projectedAssignments.forEach(a => {
      if (a.assignmentChanged && !a.bypassAward) pendingMoves.set(normalizeId(a.employeeId), a);
    });
    if (pendingMoves.size === 0) return null;

    // Build retirement dates map
    const retirementDates = new Map();
    projectedAssignments.forEach(a => {
      if (a.retirementDate) {
        const rDate = new Date(a.retirementDate).getTime();
        if (!isNaN(rDate)) retirementDates.set(normalizeId(a.employeeId), rDate);
      }
    });
    allPilots.forEach(p => {
      const id = normalizeId(p.employeeId);
      if (!retirementDates.has(id) && p.retireDate) retirementDates.set(id, p.retireDate.getTime());
    });

    // Most recent AE award date across all assignments
    let mostRecentAwardMs = 0;
    projectedAssignments.forEach(a => {
      if (a.awardDate) { const t = new Date(a.awardDate).getTime(); if (!isNaN(t) && t > mostRecentAwardMs) mostRecentAwardMs = t; }
    });
    const mostRecentAwardDate = mostRecentAwardMs > 0 ? new Date(mostRecentAwardMs) : null;

    // Target category — pilot's current (or pending) category
    const myPendingMove = pendingMoves.get(myId);
    const targetCategory = cleanCat(myPendingMove ? myPendingMove.newCategory : pilot.category);

    // Max conversion date for pilots moving into this category
    let maxConversionMs = null;
    pendingMoves.forEach(move => {
      if (cleanCat(move.newCategory) === targetCategory && move.conversionDate) {
        const t = new Date(move.conversionDate).getTime();
        if (!isNaN(t) && (maxConversionMs === null || t > maxConversionMs)) maxConversionMs = t;
      }
    });
    const maxConversionDate = maxConversionMs ? new Date(maxConversionMs) : null;

    // Count incoming/outgoing senior pilots relative to me
    let incomingSenior = 0, outgoingSenior = 0, retirementsSenior = 0;
    pendingMoves.forEach((move, pId) => {
      const oldCat = cleanCat(move.currentCategory);
      const newCat = cleanCat(move.newCategory);
      const p = allPilots.find(ap => normalizeId(ap.employeeId) === pId);
      if (!p) return;
      if (newCat === targetCategory && oldCat !== targetCategory && p.seniorityNumber < pilot.seniorityNumber) incomingSenior++;
      if (oldCat === targetCategory && newCat !== targetCategory && p.seniorityNumber < pilot.seniorityNumber) outgoingSenior++;
    });

    // Build projected "after" list for rank calculation
    const currentPilotsInCat = allPilots.filter(p => cleanCat(p.category) === targetCategory);
    const leavingIds = new Set();
    const enteringPilots = [];
    pendingMoves.forEach((move, pId) => {
      const oldCat = cleanCat(move.currentCategory);
      const newCat = cleanCat(move.newCategory);
      if (oldCat === targetCategory && newCat !== targetCategory) leavingIds.add(pId);
      if (newCat === targetCategory && oldCat !== targetCategory) {
        const p = allPilots.find(ap => normalizeId(ap.employeeId) === pId);
        if (p) enteringPilots.push(p);
      }
    });

    let afterList = currentPilotsInCat.filter(p => !leavingIds.has(normalizeId(p.employeeId)));
    afterList = [...afterList, ...enteringPilots];

    if (maxConversionMs) {
      afterList = afterList.filter(p => {
        const rDate = retirementDates.get(normalizeId(p.employeeId));
        if (rDate && rDate <= maxConversionMs) { if (p.seniorityNumber < pilot.seniorityNumber) retirementsSenior++; return false; }
        return true;
      });
    }

    afterList.sort((a, b) => a.seniorityNumber - b.seniorityNumber);
    const projectedRank = afterList.findIndex(p => normalizeId(p.employeeId) === myId) + 1 || null;
    const projectedTotal = afterList.length;

    const currentSorted = [...currentPilotsInCat].sort((a, b) => a.seniorityNumber - b.seniorityNumber);
    const currentRank = currentSorted.findIndex(p => normalizeId(p.employeeId) === myId) + 1 || null;

    const netSeniorityChange = (currentRank && projectedRank)
      ? currentRank - projectedRank
      : outgoingSenior + retirementsSenior - incomingSenior;

    return { netSeniorityChange, projectedRank: projectedRank || null, projectedTotal, maxConversionDate, mostRecentAwardDate, targetCategory };
  }, [projectedAssignments, allPilots, pilot]);

  // --- Distribution & Reserve Logic ---
  const distribution = derive(() =>
    getSeniorityDistribution(categoryPilots, pilot.seniorityNumber, 250),
    [categoryPilots, pilot.seniorityNumber]
  );

  const reserveAnalysis = derive(() => {
    if (categoryPilots.length === 0) return null;

    const resPct = getReservePercentage(pilot.base, pilot.fleet, pilot.seat);
    if (resPct === null) return null;

    // Thresholds (Percentiles 0.0 to 1.0)
    // Reserve is the bottom chunk (e.g. 15% -> 0.85 to 1.0)
    const reserveThreshold = 1.0 - resPct; 
    
    // Buffer +/- 2.5%
    const greenLimitPct = reserveThreshold - 0.025; // e.g. 0.825
    const redStartPct = reserveThreshold + 0.025;   // e.g. 0.875

    // Convert Percentiles to Seniority Numbers
    // Index in sorted array (0 is senior, N is junior)
    const greenIndex = Math.floor(categoryTotal * greenLimitPct);
    const redIndex = Math.floor(categoryTotal * redStartPct);

    // Safety checks
    const safeGreenIndex = Math.max(0, Math.min(greenIndex, categoryTotal - 1));
    const safeRedIndex = Math.max(0, Math.min(redIndex, categoryTotal - 1));

    const greenSeniorityCutoff = categoryPilots[safeGreenIndex].seniorityNumber;
    const redSeniorityStart = categoryPilots[safeRedIndex].seniorityNumber;

    return {
      resPct,
      greenSeniorityCutoff,
      redSeniorityStart
    };
  }, [categoryPilots, pilot.base, pilot.fleet, pilot.seat, categoryTotal]);

  return { categoryRank, categoryTotal, listPositionPercentage, seniorToPercentage,
    overallPositionPercentage, retirementsAhead, aeImpact, distribution, reserveAnalysis,
    totalPilots: allPilots.length };
};

const PilotStats = ({ pilot }) => {
  const state = useSeniorityAnalysis('overview');
  if (!state.model) return <AnalysisState state={state} />;
  const { categoryRank, categoryTotal, listPositionPercentage, seniorToPercentage,
    overallPositionPercentage, retirementsAhead, aeImpact, distribution, reserveAnalysis,
    totalPilots } = state.model;
  const getBarColor = (entry) => {
    // Highlight user's bin
    if (entry.rangeStart <= pilot.seniorityNumber && entry.rangeEnd > pilot.seniorityNumber) {
        return '#3b82f6'; // Blue
    }

    if (!reserveAnalysis) return '#e2e8f0'; // Gray if no data

    // Logic: 
    // Green: Entirely seniority < greenCutoff
    // Red: Entirely seniority > redStart
    // Orange: In between
    
    // Use midpoint of bin for coloring decision to smooth edges
    const midPoint = (entry.rangeStart + entry.rangeEnd) / 2;

    if (midPoint < reserveAnalysis.greenSeniorityCutoff) return '#22c55e'; // Green
    if (midPoint > reserveAnalysis.redSeniorityStart) return '#ef4444'; // Red
    return '#f97316'; // Orange (Buffer)
  };

  const pilotBinLabel = distribution.find(b => 
    b.rangeStart <= pilot.seniorityNumber && b.rangeEnd > pilot.seniorityNumber
  )?.label;

  return (
    <div className="space-y-6 mb-8">
      {/* Main Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Card 1: Overall Status */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 min-w-0">
          <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-2">Overall Seniority</h3>
          <div className="flex justify-between items-start mb-2">
            <div>
              <span className="text-3xl lg:text-4xl font-bold text-slate-900">#{pilot.seniorityNumber}</span>
              <div className="text-xs text-slate-500 mt-0.5">of {totalPilots} total</div>
            </div>
            <div className="text-right shrink-0 ml-2">
              <span className="text-2xl lg:text-3xl font-bold text-slate-700">
                {overallPositionPercentage}%
              </span>
              <div className="text-xs text-slate-500">List Position</div>
            </div>
          </div>
          
          {/* Simple visual bar representing position in global list. 0% = Top. */}
          <div className="w-full bg-slate-100 rounded-full h-2.5 mt-2 relative">
            <div 
              className={`h-2.5 rounded-full ${overallPositionPercentage > 50 ? 'bg-amber-500' : 'bg-blue-600'}`}
              style={{ width: `${overallPositionPercentage}%` }}
            ></div>
          </div>
          <div className="mt-2 text-xs text-slate-400">
            Employee #{pilot.employeeId} • {pilot.name}
          </div>
        </div>

        {/* Card 2: Category Standing */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 min-w-0">
          <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-2">
            Category Standing ({pilot.category})
          </h3>
          <div className="flex justify-between items-start mb-2">
            <div>
              <span className="text-3xl lg:text-4xl font-bold text-blue-600">#{categoryRank}</span>
              <div className="text-xs text-slate-500 mt-0.5">of {categoryTotal} in category</div>
            </div>
            <div className="text-right shrink-0 ml-2">
              <span className={`text-2xl lg:text-3xl font-bold ${listPositionPercentage > 50 ? 'text-amber-600' : 'text-emerald-600'}`}>
                {listPositionPercentage}%
              </span>
              <div className="text-xs text-slate-500">List Position</div>
            </div>
          </div>
          
          {/* Simple visual bar representing position in list. */}
          <div className="w-full bg-slate-100 rounded-full h-2.5 mt-2 relative">
            <div 
              className={`h-2.5 rounded-full ${listPositionPercentage > 50 ? 'bg-amber-500' : 'bg-blue-600'}`}
              style={{ width: `${listPositionPercentage}%` }}
            ></div>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            You are senior to <span className="font-semibold text-slate-700">{seniorToPercentage}%</span> of pilots in this category.
          </p>
        </div>

        {/* Card 3: Progression Opportunity */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 min-w-0">
          <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-2">12 Month Movement</h3>
          <div className="text-3xl font-bold text-slate-800 mb-1">+{retirementsAhead}</div>
          <div className="text-xs text-slate-500">Projected spots gained from senior retirements</div>
        </div>
      </div>

      {/* AE Impact Summary Card */}
      {aeImpact && (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="p-6">
            <h3 className="text-lg font-bold text-slate-800 mb-1">AE Impact Summary</h3>
            <p className="text-xs text-slate-500 mb-5">
              As of the most recent AE activity
              {aeImpact.mostRecentAwardDate ? ` (${fmtMonthYear(aeImpact.mostRecentAwardDate)})` : ''}
              {aeImpact.maxConversionDate ? (
                <>, estimated category impact for <strong className="text-slate-700">{fmtMonthYear(aeImpact.maxConversionDate)}</strong>.</>
              ) : '.'}
            </p>
            <div className="grid grid-cols-2 gap-4">
              {/* Net Seniority Change */}
              <div className={`rounded-lg p-4 border ${aeImpact.netSeniorityChange >= 0 ? 'bg-green-50 border-green-100' : 'bg-red-50 border-red-100'}`}>
                <div className={`text-xs font-bold uppercase mb-2 ${aeImpact.netSeniorityChange >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                  Net Seniority Change
                </div>
                <div className={`text-3xl font-bold ${aeImpact.netSeniorityChange >= 0 ? 'text-green-900' : 'text-red-900'}`}>
                  {aeImpact.netSeniorityChange > 0 ? '+' : ''}{aeImpact.netSeniorityChange}
                </div>
                <p className={`text-xs mt-1 ${aeImpact.netSeniorityChange >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                  {aeImpact.netSeniorityChange > 0
                    ? 'Gained relative seniority in category'
                    : aeImpact.netSeniorityChange < 0
                      ? 'Lost relative seniority in category'
                      : 'No change in relative seniority'}
                </p>
              </div>
              {/* Projected Category Rank */}
              <div className="bg-slate-50 rounded-lg p-4 border border-slate-200">
                <div className="text-xs font-bold text-slate-600 uppercase mb-2">Projected Category Rank</div>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-bold text-slate-900">
                    {aeImpact.projectedRank !== null ? `#${aeImpact.projectedRank}` : 'N/A'}
                  </span>
                  {aeImpact.projectedRank && aeImpact.projectedTotal ? (
                    <span className="text-xs font-semibold text-slate-600 bg-slate-200 px-2 py-0.5 rounded-full">
                      {((aeImpact.projectedRank / aeImpact.projectedTotal) * 100).toFixed(1)}%
                    </span>
                  ) : null}
                </div>
                {aeImpact.projectedRank && aeImpact.projectedTotal ? (
                  <p className="text-xs text-slate-500 mt-1">
                    of {aeImpact.projectedTotal} pilots in {aeImpact.targetCategory}
                  </p>
                ) : null}
              </div>
            </div>
            <p className="text-xs text-slate-400 mt-4 text-right">See AE Analysis tab for more detail.</p>
          </div>
        </div>
      )}

      {/* Distribution Chart Section */}
      <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
         <div className="flex flex-col md:flex-row md:items-center justify-between mb-6">
            <div>
              <h3 className="text-lg font-bold text-slate-800">Current Category Distribution</h3>
              <p className="text-sm text-slate-500">Where you sit relative to peers in {pilot.base} {pilot.fleet} {pilot.seat}</p>
            </div>
            {reserveAnalysis && (
               <div className="flex items-center gap-3 mt-4 md:mt-0 text-xs bg-slate-50 p-2 rounded-lg border border-slate-100">
                  <div className="flex items-center gap-1.5">
                    <div className="w-3 h-3 rounded-full bg-green-500"></div>
                    <span className="text-slate-600 font-medium">Line Holder</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="w-3 h-3 rounded-full bg-orange-500"></div>
                    <span className="text-slate-600 font-medium">Buffer (5%)</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="w-3 h-3 rounded-full bg-red-500"></div>
                    <span className="text-slate-600 font-medium">Reserve (~{(reserveAnalysis.resPct * 100).toFixed(1)}%)</span>
                  </div>
               </div>
            )}
         </div>

         <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={distribution} margin={{ top: 30, right: 30, left: 0, bottom: 0 }}>
                <XAxis 
                  dataKey="label" 
                  tick={{fontSize: 10, fill: '#64748b'}} 
                  interval="preserveStartEnd"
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
                        <div className="bg-slate-800 text-white text-xs p-3 rounded-lg shadow-xl border border-slate-700">
                          <p className="font-bold mb-1 border-b border-slate-600 pb-1">Seniority {label} - {parseInt(label )+250}</p>
                          <p className="flex justify-between gap-4"><span>Pilots:</span> <span className="font-mono">{payload[0].value}</span></p>
                          {isUserBin && <p className="text-blue-300 font-bold mt-1">You are here</p>}
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Bar dataKey="count" radius={[3, 3, 0, 0]}>
                  {distribution.map((entry, index) => (
                    <Cell 
                      key={`cell-${index}`} 
                      fill={getBarColor(entry)} 
                      fillOpacity={0.9}
                    />
                  ))}
                </Bar>
                {pilotBinLabel && (
                  <ReferenceLine 
                    x={pilotBinLabel} 
                    stroke="#1e293b" 
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    label={{ 
                      value: 'YOU', 
                      position: 'top', 
                      fill: "#1e293b",
                      fontSize: 10,
                      fontWeight: 'bold',
                    }} 
                  />
                )}
              </BarChart>
            </ResponsiveContainer>
         </div>
         {reserveAnalysis ? (
             <div className="mt-2 text-[10px] text-slate-400 text-center italic">
               *Thresholds estimated based on historical reserve percentage of {(reserveAnalysis.resPct * 100).toFixed(1)}% for this category.
             </div>
         ) : (
            <div className="mt-2 text-[10px] text-slate-400 text-center italic">
               Reserve data not available for this category.
            </div>
         )}
      </div>

    </div>
  );
};

export default PilotStats;
