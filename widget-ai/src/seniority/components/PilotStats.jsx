
import React, { useMemo } from 'react';
import { getSeniorityDistribution } from '../utils/dataProcessor';
import { getReservePercentage } from '../utils/reserveData';
import { ArrowRight, Info } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, ReferenceLine } from 'recharts';

const PilotStats = ({ pilot, allPilots }) => {
  // Calculate standings
  const categoryPilots = useMemo(() => {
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
  const retirementsAhead = useMemo(() => {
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


  // --- Distribution & Reserve Logic ---
  const distribution = useMemo(() => 
    getSeniorityDistribution(categoryPilots, pilot.seniorityNumber, 250),
    [categoryPilots, pilot.seniorityNumber]
  );

  const reserveAnalysis = useMemo(() => {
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
              <div className="text-xs text-slate-500 mt-0.5">of {allPilots.length} total</div>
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
          <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-2">12 Month Movement Outlook</h3>
          <div className="flex flex-wrap items-center justify-between mb-4 gap-3">
            <div className="min-w-0">
              <div className="text-3xl font-bold text-slate-800">{retirementsAhead}</div>
              <div className="text-xs text-slate-500">Senior pilots retiring in the next 12 months</div>
            </div>
            <div className="h-10 w-10 shrink-0 bg-green-100 rounded-full flex items-center justify-center text-green-600 font-bold">
              +{retirementsAhead}
            </div>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            Based on mandatory retirements of more senior pilots over the next 12 months, you are projected to move up at least {retirementsAhead} spots on the global seniority list.
          </p>
        </div>
      </div>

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
