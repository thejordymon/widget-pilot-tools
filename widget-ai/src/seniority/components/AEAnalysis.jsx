
import React, { useState } from 'react';
import { BarChart2, FileSpreadsheet, CheckCircle, XCircle, ChevronDown, ChevronUp, RefreshCw } from 'lucide-react';
import { useSeniorityAnalysis } from '../services/seniorityApi';
import AnalysisState from './AnalysisState';

const cleanCategory = (cat) => {
    if (!cat) return 'Unknown';
    const upperCat = cat.toUpperCase().replace(/\s+/g, '');
    if (upperCat === 'NBCNEWB' || /^\d{2}[A-Z]{3}\d/.test(upperCat)) {
        return 'New Hire';
    }
    if (upperCat.startsWith('NBC')) {
        return 'Leave of Absence';
    }
    return cat;
};

const parseCategory = (cat) => {
    if (cat === 'New Hire' || cat === 'Leave of Absence' || cat === 'Unknown') {
        return { base: '', fleet: '', seat: '' };
    }
    if (cat.length >= 5) {
        const base = cat.substring(0, 3);
        let seat = '';
        let fleet = '';
        if (cat.endsWith('CA') || cat.endsWith('FO')) {
            seat = cat.substring(cat.length - 2);
            fleet = cat.substring(3, cat.length - 2);
        } else {
            seat = cat.substring(cat.length - 1);
            fleet = cat.substring(3, cat.length - 1);
        }
        return { base, fleet, seat };
    }
    return { base: '', fleet: '', seat: '' };
};

// eslint-disable-next-line react-refresh/only-export-components
export const calculateAEAnalysis = ({ pilot, aeData, allPilots, projectedAssignments,
  filterBase = '', filterFleet = '', filterSeat = '', showSupIns = false,
  sortConfig = null, selectedImpactCategory = null }) => {
  const derive = fn => fn();
  
  // Helper to parse "DDMMMYY" date strings (e.g. "13FEB26")
  const _parseAwardDate = (dateStr) => {
      if (!dateStr) return 0;
      // If it's already ISO (YYYY-MM-DD), Date.parse works
      if (dateStr.includes('-')) return new Date(dateStr).getTime();
      
      // Handle DDMMMYY
      const months = {
          'JAN': 0, 'FEB': 1, 'MAR': 2, 'APR': 3, 'MAY': 4, 'JUN': 5,
          'JUL': 6, 'AUG': 7, 'SEP': 8, 'OCT': 9, 'NOV': 10, 'DEC': 11
      };
      
      const match = dateStr.match(/^(\d{1,2})([A-Z]{3})(\d{2})$/i);
      if (match) {
          const day = parseInt(match[1]);
          const monthStr = match[2].toUpperCase();
          const year = 2000 + parseInt(match[3]); // Assume 20xx
          const month = months[monthStr];
          if (month !== undefined) {
              return new Date(year, month, day).getTime();
          }
      }
      return 0;
  };

  // 1. Use Projected Assignments from DB View (or empty map if not available)
  const pendingMoves = derive(() => {
      const moves = new Map();
      if (!projectedAssignments) return moves;

      const normalizeId = (id) => { const s = id ? String(id).trim() : ''; return /^\d+$/.test(s) ? s.padStart(6, '0') : s; };

      projectedAssignments.forEach(assignment => {
          // Filter out bypass for the impact to categories
          if (assignment.assignmentChanged && !assignment.bypassAward) {
              const pId = normalizeId(assignment.employeeId);
              moves.set(pId, assignment);
          }
      });

      return moves;
  }, [projectedAssignments]);

  // Get the most recent award for the SELECTED pilot (for the summary card)
  const latestAward = derive(() => {
      if (!projectedAssignments || projectedAssignments.length === 0) return null;
      
      const normalizeId = (id) => { const s = id ? String(id).trim() : ''; return /^\d+$/.test(s) ? s.padStart(6, '0') : s; };
      const myId = normalizeId(pilot.employeeId);

      // Filter to only include actual changes or bypassed awards for this pilot
      const myAssignments = projectedAssignments.filter(a => 
          normalizeId(a.employeeId) === myId && (a.assignmentChanged || a.bypassAward)
      );

      if (myAssignments.length === 0) return null;

      // Sort by awardDate descending
      myAssignments.sort((a, b) => {
          const dateA = new Date(a.awardDate).getTime();
          const dateB = new Date(b.awardDate).getTime();
          return dateB - dateA;
      });

      const userAward = myAssignments[0];
      
      // If newCategory is empty (e.g. because assignment didn't change), fallback to currentCategory
      const awardedCategory = userAward.newCategory || userAward.currentCategory;
      
      return {
          date: userAward.awardDate,
          userAward: {
              category: awardedCategory,
              conversionDate: userAward.conversionDate,
              trainingMonth: userAward.trainingMonth,
              bypassAward: userAward.bypassAward,
          }
      };
  }, [projectedAssignments, pilot.employeeId]);

  // Map each pilot to their retirement date
  const retirementDates = derive(() => {
      const dates = new Map();
      const normalizeId = (id) => { const s = id ? String(id).trim() : ''; return /^\d+$/.test(s) ? s.padStart(6, '0') : s; };

      if (projectedAssignments) {
          projectedAssignments.forEach(a => {
              if (a.retirementDate) {
                  const rDate = new Date(a.retirementDate).getTime();
                  if (!isNaN(rDate)) {
                      dates.set(normalizeId(a.employeeId), rDate);
                  }
              }
          });
      }

      if (allPilots) {
          allPilots.forEach(p => {
              const id = normalizeId(p.employeeId);
              if (!dates.has(id) && p.retireDate) {
                  dates.set(id, p.retireDate.getTime());
              }
          });
      }

      return dates;
  }, [projectedAssignments, allPilots]);

  // Calculate Overall AE Summary (Before vs After) using PENDING MOVES
  const categoryChanges = derive(() => {
      if (!allPilots || allPilots.length === 0) return null;

      const normalizeId = (id) => { const s = id ? String(id).trim() : ''; return /^\d+$/.test(s) ? s.padStart(6, '0') : s; };

      // 1. Map each pilot to their projected category
      const projectedCategories = new Map(); // employeeId -> category
      
      allPilots.forEach(p => {
          const id = normalizeId(p.employeeId);
          const move = pendingMoves.get(id);
          projectedCategories.set(id, cleanCategory(move ? move.newCategory : p.category));
      });

      // 2. Build stats per category
      const catStats = new Map();

      // Initialize with all known categories
      allPilots.forEach(p => {
          const cat = cleanCategory(p.category);
          if (!catStats.has(cat)) {
              catStats.set(cat, { before: 0, after: 0, mostJunior: 0, moreSeniorThanMe: 0, maxConversionDate: null, retirements: 0 });
          }
      });
      pendingMoves.forEach(move => {
          const cat = cleanCategory(move.newCategory);
          if (!catStats.has(cat)) {
              catStats.set(cat, { before: 0, after: 0, mostJunior: 0, moreSeniorThanMe: 0, maxConversionDate: null, retirements: 0 });
          }
          
          if (move.conversionDate) {
              const moveDate = new Date(move.conversionDate).getTime();
              const stats = catStats.get(cat);
              if (!isNaN(moveDate) && (stats.maxConversionDate === null || moveDate > stats.maxConversionDate)) {
                  stats.maxConversionDate = moveDate;
              }
          }
      });

      // Calculate 'before'
      allPilots.forEach(p => {
          const cat = cleanCategory(p.category);
          const stats = catStats.get(cat);
          stats.before += 1;
      });

      // Calculate 'after', 'mostJunior', 'moreSeniorThanMe', and 'retirements'
      allPilots.forEach(p => {
          const id = normalizeId(p.employeeId);
          const projCat = projectedCategories.get(id);
          const stats = catStats.get(projCat);
          
          // Check if pilot retires before or on the maxConversionDate of their projected category
          const rDate = retirementDates.get(id);
          const maxConvDate = stats.maxConversionDate;
          
          if (rDate && maxConvDate && rDate <= maxConvDate) {
              // Pilot will be retired by the time this category's moves are complete
              stats.retirements += 1;
              return; // Skip adding to 'after' counts
          }

          stats.after += 1;
          if (p.seniorityNumber > stats.mostJunior) {
              stats.mostJunior = p.seniorityNumber;
          }
          if (p.seniorityNumber < pilot.seniorityNumber) {
              stats.moreSeniorThanMe += 1;
          }
      });

      // 3. Format results
      const results = [];

      catStats.forEach((stats, cat) => {
          if (stats.after > 0 || stats.before > 0) {
              results.push({ 
                  category: cat, 
                  before: stats.before, 
                  after: stats.after, 
                  diff: stats.after - stats.before,
                  mostJunior: stats.mostJunior,
                  projectedRank: stats.moreSeniorThanMe + 1,
                  maxConversionDate: stats.maxConversionDate,
                  retirements: stats.retirements
              });
          }
      });

      return results.sort((a, b) => a.category.localeCompare(b.category));
  }, [pendingMoves, allPilots, pilot.seniorityNumber, retirementDates]);

  // Calculate Pilot Impact Summary using PENDING MOVES
  const pilotImpact = derive(() => {
      if (!allPilots || allPilots.length === 0) return null;

      // Determine target category:
      // If selected pilot has a pending move, use that. Otherwise current category.
      const normalizeId = (id) => { const s = id ? String(id).trim() : ''; return /^\d+$/.test(s) ? s.padStart(6, '0') : s; };
      const myId = normalizeId(pilot.employeeId);
      const myPendingMove = pendingMoves.get(myId);
      
      const targetCategory = selectedImpactCategory || cleanCategory(myPendingMove 
          ? myPendingMove.newCategory
          : pilot.category);
          
      // Find max conversion date for target category
      let maxConversionDate = null;
      pendingMoves.forEach(move => {
          if (cleanCategory(move.newCategory) === targetCategory && move.conversionDate) {
              const moveDate = new Date(move.conversionDate).getTime();
              if (!isNaN(moveDate) && (maxConversionDate === null || moveDate > maxConversionDate)) {
                  maxConversionDate = moveDate;
              }
          }
      });
      
      let incomingSenior = 0;
      let incomingJunior = 0;
      let outgoingSenior = 0;
      let outgoingJunior = 0;
      let retirementsSenior = 0;
      let retirementsJunior = 0;

      const incomingSources = {};
      const outgoingDestinations = {};

      // Analyze all pending moves to see who is entering/leaving TARGET category
      pendingMoves.forEach((move, pId) => {
          const oldCat = cleanCategory(move.currentCategory);
          const newCat = cleanCategory(move.newCategory);
          
          const p = allPilots.find(pilot => normalizeId(pilot.employeeId) === pId);
          if (!p) return;

          // 1. Incoming: Moving INTO target category
          if (newCat === targetCategory && oldCat !== targetCategory) {
              if (p.seniorityNumber < pilot.seniorityNumber) {
                  incomingSenior++;
              } else {
                  incomingJunior++;
              }
              incomingSources[oldCat] = (incomingSources[oldCat] || 0) + 1;
          }

          // 2. Outgoing: Moving OUT OF target category
          if (oldCat === targetCategory && newCat !== targetCategory) {
               if (p.seniorityNumber < pilot.seniorityNumber) {
                  outgoingSenior++;
              } else {
                  outgoingJunior++;
              }
              outgoingDestinations[newCat] = (outgoingDestinations[newCat] || 0) + 1;
          }
      });

      // Calculate Projected Rank and Percentage
      // 1. Identify all pilots currently in target category
      const currentPilotsInCat = allPilots.filter(p => cleanCategory(p.category) === targetCategory);
      
      // 2. Identify moves for "After" list construction
      const leavingIds = new Set();
      const enteringPilots= [];
      
      pendingMoves.forEach((move, pId) => {
          const oldCat = cleanCategory(move.currentCategory);
          const newCat = cleanCategory(move.newCategory);
          
          if (oldCat === targetCategory && newCat !== targetCategory) {
              leavingIds.add(pId);
          }
          if (newCat === targetCategory && oldCat !== targetCategory) {
              const p = allPilots.find(pilot => normalizeId(pilot.employeeId) === pId);
              if (p) enteringPilots.push(p);
          }
      });

      // 3. Construct "After" list
      let afterList = currentPilotsInCat.filter(p => !leavingIds.has(normalizeId(p.employeeId)));
      afterList = [...afterList, ...enteringPilots];
      
      // Filter out retirements
      if (maxConversionDate) {
          afterList = afterList.filter(p => {
              const rDate = retirementDates.get(normalizeId(p.employeeId));
              if (rDate && rDate <= maxConversionDate) {
                  if (p.seniorityNumber < pilot.seniorityNumber) {
                      retirementsSenior++;
                  } else if (p.seniorityNumber > pilot.seniorityNumber) {
                      retirementsJunior++;
                  }
                  outgoingDestinations['Retirement'] = (outgoingDestinations['Retirement'] || 0) + 1;
                  return false; // Remove from list
              }
              return true;
          });
      }
      
      // Sort by seniority
      afterList.sort((a, b) => a.seniorityNumber - b.seniorityNumber);
      
      // 4. Find User Rank in Projected List
      const userRankIndex = afterList.findIndex(p => normalizeId(p.employeeId) === myId);
      const projectedRank = userRankIndex !== -1 ? userRankIndex + 1 : null;
      const projectedTotal = afterList.length;
      const projectedPercent = projectedRank ? (projectedRank / projectedTotal) * 100 : null;

      // 5. Find User Rank in Current List (if applicable)
      // Sort current list by seniority first to be safe
      currentPilotsInCat.sort((a, b) => a.seniorityNumber - b.seniorityNumber);
      const currentRankIndex = currentPilotsInCat.findIndex(p => normalizeId(p.employeeId) === myId);
      const currentRank = currentRankIndex !== -1 ? currentRankIndex + 1 : null;

      // 6. Calculate Seniority Change
      // If user is in both lists, it's Current - Projected.
      // If user is new to category, we use the net change of senior pilots as a proxy for "relative improvement"
      let netSeniorityChange = 0;
      if (currentRank !== null && projectedRank !== null) {
          netSeniorityChange = currentRank - projectedRank;
      } else {
          netSeniorityChange = outgoingSenior + retirementsSenior - incomingSenior;
      }

      return {
          targetCategory,
          isFutureCategory: !!myPendingMove,
          incomingSenior,
          incomingJunior,
          outgoingSenior,
          outgoingJunior,
          retirementsSenior,
          retirementsJunior,
          netSeniorityChange,
          projectedRank,
          projectedTotal,
          projectedPercent,
          maxConversionDate,
          incomingSources,
          outgoingDestinations
      };
  }, [pendingMoves, allPilots, pilot, retirementDates, selectedImpactCategory]);

  const filterOptions = derive(() => {
      const bases = new Set();
      const fleets = new Set();
      const seats = new Set();
      
      if (categoryChanges) {
          categoryChanges.forEach(c => {
              const { base, fleet, seat } = parseCategory(c.category);
              if (base) bases.add(base);
              if (fleet) fleets.add(fleet);
              if (seat) seats.add(seat);
          });
      }
      
      return {
          bases: Array.from(bases).sort(),
          fleets: Array.from(fleets).sort(),
          seats: Array.from(seats).sort()
      };
  }, [categoryChanges]);

  // All unique categories available for the "Change Category" picker
  const allCategories = derive(() => {
      if (!allPilots) return [];
      const cats = new Set(allPilots.map(p => cleanCategory(p.category)).filter(c => c && c !== 'Unknown'));
      return Array.from(cats).sort();
  }, [allPilots]);

  const filteredCategoryChanges = derive(() => {
      if (!categoryChanges) return null;
      let filtered = categoryChanges.filter(c => {
          if (!showSupIns && (c.category.includes('SUP') || c.category.includes('INS'))) {
              return false;
          }
          const { base, fleet, seat } = parseCategory(c.category);
          if (filterBase && base !== filterBase) return false;
          if (filterFleet && fleet !== filterFleet) return false;
          if (filterSeat && seat !== filterSeat) return false;
          return true;
      });

      if (sortConfig !== null) {
          filtered.sort((a, b) => {
              if (sortConfig.key === 'mostJunior') {
                  if (a.mostJunior < b.mostJunior) {
                      return sortConfig.direction === 'asc' ? -1 : 1;
                  }
                  if (a.mostJunior > b.mostJunior) {
                      return sortConfig.direction === 'asc' ? 1 : -1;
                  }
                  return 0;
              }
              if (sortConfig.key === 'projectedSeniority') {
                  const aPercent = a.after > 0 ? (a.projectedRank / a.after) : 0;
                  const bPercent = b.after > 0 ? (b.projectedRank / b.after) : 0;
                  if (aPercent < bPercent) {
                      return sortConfig.direction === 'asc' ? -1 : 1;
                  }
                  if (aPercent > bPercent) {
                      return sortConfig.direction === 'asc' ? 1 : -1;
                  }
                  return 0;
              }
              return 0;
          });
      }
      return filtered;
  }, [categoryChanges, filterBase, filterFleet, filterSeat, showSupIns, sortConfig]);

  return { latestAward, pilotImpact, filterOptions, allCategories, categoryChanges, filteredCategoryChanges,
    hasAEData: Boolean(aeData?.length) };
};

const AEAnalysis = ({ pilot }) => {
  const [filterBase, setFilterBase] = useState('');
  const [filterFleet, setFilterFleet] = useState('');
  const [filterSeat, setFilterSeat] = useState('');
  const [showSupIns, setShowSupIns] = useState(false);
  const [showFlowDiagram, setShowFlowDiagram] = useState(false);
  const [sortConfig, setSortConfig] = useState(null);
  const [selectedImpactCategory, setSelectedImpactCategory] = useState(null);
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);
  const handleSort = key => setSortConfig(previous => ({
    key, direction: previous?.key === key && previous.direction === 'asc' ? 'desc' : 'asc',
  }));
  const state = useSeniorityAnalysis('ae', {
    filterBase, filterFleet, filterSeat, showSupIns, sortConfig, selectedImpactCategory,
  });
  if (!state.model) return <AnalysisState state={state} />;
  const { latestAward, pilotImpact, filterOptions, allCategories, categoryChanges, filteredCategoryChanges, hasAEData } = state.model;
  return (
    <div className="space-y-6">
        {/* Award Summary Card */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                    <FileSpreadsheet size={20} className="text-blue-600"/>
                    Latest AE Award Summary
                </h3>
                {latestAward && (
                    <span className="text-xs font-medium text-slate-500 bg-slate-100 px-2 py-1 rounded">
                        Award Date: {latestAward.date}
                    </span>
                )}
            </div>

            {latestAward ? (
                <div className="rounded-lg border p-4 bg-green-50 border-green-200">
                    <div className="flex items-start gap-3">
                        <CheckCircle className="text-green-600 mt-0.5" size={24} />
                        <div>
                            <h4 className="font-bold text-green-800 text-lg">New Category Awarded!</h4>
                            <div className="mt-2 grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-green-900">
                                <div>
                                    <span className="font-semibold text-green-700 block text-xs uppercase">Awarded Category</span>
                                    <span className="text-xl font-bold">{latestAward.userAward.category}</span>
                                </div>
                                <div>
                                    <span className="font-semibold text-green-700 block text-xs uppercase">Projected Conversion</span>
                                    <span className="font-medium">
                                        {latestAward.userAward.conversionDate 
                                            ? new Date(latestAward.userAward.conversionDate).toLocaleDateString() 
                                            : "See Training Dept"}
                                    </span>
                                </div>
                                <div>
                                    <span className="font-semibold text-green-700 block text-xs uppercase">Projected Training Month</span>
                                    <span>{latestAward.userAward.trainingMonth || "N/A - Base Transfer"}</span>
                                </div>
                                <div>
                                    <span className="font-semibold text-green-700 block text-xs uppercase">Bypass?</span>
                                    <span>{latestAward.userAward.bypassAward ? "Yes" : "No"}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            ) : (
                hasAEData ? (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                        <div className="flex items-center gap-3 text-slate-600">
                            <CheckCircle className="text-slate-400" size={24} />
                            <div>
                                <h4 className="font-bold text-slate-700">No Changes</h4>
                                <p className="text-sm text-slate-500">
                                    You have no projected changes in the current AE data.
                                </p>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="text-center py-8 text-slate-400 italic">
                        No AE data available. Please upload the latest AE award file in Settings.
                    </div>
                )
            )}
        </div>

        {/* Pilot Impact Summary */}
        {pilotImpact && (
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                    <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2 flex-wrap">
                        <BarChart2 size={20} className="text-blue-600"/>
                        Category Impact Analysis:
                        <span className="text-blue-600">
                            {pilotImpact.targetCategory}
                            {pilotImpact.maxConversionDate && (
                                <span className="text-slate-500 text-sm font-normal ml-2">
                                    (Est {new Date(pilotImpact.maxConversionDate).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })})
                                </span>
                            )}
                        </span>
                        {selectedImpactCategory && (
                            <span className="text-xs font-normal text-amber-600 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                                custom
                            </span>
                        )}
                    </h3>
                    <div className="flex items-center gap-2 shrink-0">
                        {selectedImpactCategory && (
                            <button
                                onClick={() => { setSelectedImpactCategory(null); setShowCategoryPicker(false); }}
                                className="text-xs text-slate-500 hover:text-slate-700 underline"
                            >
                                Reset to my category
                            </button>
                        )}
                        {showCategoryPicker ? (
                            <select
                                className="text-sm border border-blue-400 rounded-lg px-3 py-1.5 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-sm"
                                value={selectedImpactCategory || ''}
                                autoFocus
                                onChange={(e) => {
                                    setSelectedImpactCategory(e.target.value || null);
                                    setShowCategoryPicker(false);
                                }}
                                onBlur={() => setShowCategoryPicker(false)}
                            >
                                <option value="">— My Category ({cleanCategory(pilot.category)}) —</option>
                                {allCategories.map(c => <option key={c} value={c}>{c}</option>)}
                            </select>
                        ) : (
                            <button
                                onClick={() => setShowCategoryPicker(true)}
                                className="flex items-center gap-1.5 text-xs bg-slate-100 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-300 text-slate-600 border border-slate-200 px-3 py-1.5 rounded-lg transition-colors"
                            >
                                <RefreshCw size={12} />
                                Change Category
                            </button>
                        )}
                    </div>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-5 gap-6">
                    {/* Incoming */}
                    <div className="bg-blue-50 rounded-lg p-4 border border-blue-100">
                        <h4 className="text-sm font-bold text-blue-800 uppercase mb-2">Incoming Pilots</h4>
                        <div className="text-3xl font-bold text-blue-900 mb-1">{pilotImpact.incomingSenior + pilotImpact.incomingJunior}</div>
                        <div className="text-xs text-blue-700 space-y-1">
                            <div className="flex justify-between">
                                <span>Senior to you:</span>
                                <span className="font-bold">{pilotImpact.incomingSenior}</span>
                            </div>
                            <div className="flex justify-between">
                                <span>Junior to you:</span>
                                <span className="font-bold">{pilotImpact.incomingJunior}</span>
                            </div>
                        </div>
                    </div>

                    {/* Outgoing */}
                    <div className="bg-orange-50 rounded-lg p-4 border border-orange-100">
                        <h4 className="text-sm font-bold text-orange-800 uppercase mb-2">Outgoing Pilots</h4>
                        <div className="text-3xl font-bold text-orange-900 mb-1">{pilotImpact.outgoingSenior + pilotImpact.outgoingJunior}</div>
                        <div className="text-xs text-orange-700 space-y-1">
                            <div className="flex justify-between">
                                <span>Senior to you:</span>
                                <span className="font-bold">{pilotImpact.outgoingSenior}</span>
                            </div>
                            <div className="flex justify-between">
                                <span>Junior to you:</span>
                                <span className="font-bold">{pilotImpact.outgoingJunior}</span>
                            </div>
                        </div>
                    </div>

                    {/* Retirements */}
                    <div className="bg-purple-50 rounded-lg p-4 border border-purple-100">
                        <h4 className="text-sm font-bold text-purple-800 uppercase mb-2">Retirements</h4>
                        <div className="text-3xl font-bold text-purple-900 mb-1">{pilotImpact.retirementsSenior + pilotImpact.retirementsJunior}</div>
                        <div className="text-xs text-purple-700 space-y-1">
                            <div className="flex justify-between">
                                <span>Senior to you:</span>
                                <span className="font-bold">{pilotImpact.retirementsSenior}</span>
                            </div>
                            <div className="flex justify-between">
                                <span>Junior to you:</span>
                                <span className="font-bold">{pilotImpact.retirementsJunior}</span>
                            </div>
                        </div>
                    </div>

                    {/* Net Impact */}
                    <div className={`rounded-lg p-4 border ${pilotImpact.netSeniorityChange >= 0 ? 'bg-green-50 border-green-100' : 'bg-red-50 border-red-100'}`}>
                        <h4 className={`text-sm font-bold uppercase mb-2 ${pilotImpact.netSeniorityChange >= 0 ? 'text-green-800' : 'text-red-800'}`}>
                            Net Seniority Change
                        </h4>
                        <div className={`text-3xl font-bold mb-1 ${pilotImpact.netSeniorityChange >= 0 ? 'text-green-900' : 'text-red-900'}`}>
                            {pilotImpact.netSeniorityChange > 0 ? '+' : ''}{pilotImpact.netSeniorityChange}
                        </div>
                        <p className={`text-xs ${pilotImpact.netSeniorityChange >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                            {pilotImpact.netSeniorityChange > 0 
                                ? "You gained relative seniority in category." 
                                : pilotImpact.netSeniorityChange < 0 
                                    ? "You lost relative seniority in category." 
                                    : "No change in relative seniority."}
                        </p>
                    </div>

                    {/* Projected Seniority */}
                    <div className="bg-slate-50 rounded-lg p-4 border border-slate-200">
                        <h4 className="text-sm font-bold text-slate-800 uppercase mb-2">Projected Seniority</h4>
                        <div className="text-3xl font-bold text-slate-900 mb-1">
                            {pilotImpact.projectedPercent !== null ? `${pilotImpact.projectedPercent.toFixed(1)}%` : 'N/A'}
                        </div>
                        <div className="text-xs text-slate-600">
                            {pilotImpact.projectedRank && pilotImpact.projectedTotal ? (
                                <span>Rank <strong>{pilotImpact.projectedRank}</strong> of <strong>{pilotImpact.projectedTotal}</strong></span>
                            ) : (
                                <span>Rank data unavailable</span>
                            )}
                        </div>
                    </div>
                </div>

                {/* Flow Diagram */}
                <div className="mt-8 border-t border-slate-200 pt-6">
                    <button 
                        onClick={() => setShowFlowDiagram(!showFlowDiagram)}
                        className="w-full flex items-center justify-center gap-2 py-2 text-sm font-bold text-slate-600 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 rounded-lg transition-colors border border-slate-200"
                    >
                        {showFlowDiagram ? 'Hide Pilot Movement Flow' : 'Show Pilot Movement Flow'}
                        {showFlowDiagram ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </button>
                    
                    {showFlowDiagram && (
                        <div className="mt-6">
                            <div className="relative flex flex-col md:flex-row items-stretch justify-center gap-4 md:gap-16">
                                
                                {/* Incoming Sources */}
                                <div className="flex-1 flex flex-col justify-center">
                                    <div className="text-xs font-bold text-slate-500 uppercase text-center mb-2">Incoming From</div>
                                    <div className="relative flex flex-col gap-3">
                                        {/* Vertical line connecting all items */}
                                        {Object.entries(pilotImpact.incomingSources).length > 1 && (
                                            <div className="hidden md:block absolute -right-8 top-[24px] bottom-[24px] w-0.5 bg-slate-300"></div>
                                        )}
                                        {/* Horizontal line from vertical line to center box */}
                                        {Object.entries(pilotImpact.incomingSources).length > 0 && (
                                            <div className="hidden md:block absolute -right-16 top-1/2 w-8 h-0.5 bg-slate-300"></div>
                                        )}
                                        
                                        {Object.entries(pilotImpact.incomingSources).length > 0 ? (
                                            Object.entries(pilotImpact.incomingSources)
                                                .sort((a, b) => (b[1] ) - (a[1] ))
                                                .map(([source, count]) => (
                                                    <div key={source} className="relative bg-blue-50 border border-blue-100 rounded-lg p-3 flex justify-between items-center shadow-sm">
                                                        <span className="text-sm font-medium text-blue-900">{source}</span>
                                                        <span className="bg-blue-200 text-blue-800 text-xs font-bold px-2 py-1 rounded-full">{count}</span>
                                                        {/* Horizontal line extending right to the vertical line */}
                                                        <div className="hidden md:block absolute top-1/2 -right-8 w-8 h-0.5 bg-slate-300"></div>
                                                    </div>
                                                ))
                                        ) : (
                                            <div className="text-sm text-slate-400 text-center italic py-4">No incoming pilots</div>
                                        )}
                                    </div>
                                </div>

                                {/* Target Category */}
                                <div className="w-full md:w-64 flex flex-col justify-center items-center py-8 md:py-0 z-10">
                                    <div className="bg-slate-800 text-white rounded-xl p-6 shadow-md text-center w-full">
                                        <div className="text-xs text-slate-300 uppercase font-bold mb-1">Target Category</div>
                                        <div className="text-xl font-bold">{pilotImpact.targetCategory}</div>
                                        <div className="mt-4 flex justify-center gap-4 text-sm">
                                            <div className="flex flex-col items-center">
                                                <span className="text-slate-400 text-xs">In</span>
                                                <span className="text-blue-400 font-bold">+{pilotImpact.incomingSenior + pilotImpact.incomingJunior}</span>
                                            </div>
                                            <div className="flex flex-col items-center">
                                                <span className="text-slate-400 text-xs">Out</span>
                                                <span className="text-orange-400 font-bold">-{pilotImpact.outgoingSenior + pilotImpact.outgoingJunior + pilotImpact.retirementsSenior + pilotImpact.retirementsJunior}</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Outgoing Destinations */}
                                <div className="flex-1 flex flex-col justify-center">
                                    <div className="text-xs font-bold text-slate-500 uppercase text-center mb-2">Outgoing To</div>
                                    <div className="relative flex flex-col gap-3">
                                        {/* Vertical line connecting all items */}
                                        {Object.entries(pilotImpact.outgoingDestinations).length > 1 && (
                                            <div className="hidden md:block absolute -left-8 top-[24px] bottom-[24px] w-0.5 bg-slate-300"></div>
                                        )}
                                        {/* Horizontal line from vertical line to center box */}
                                        {Object.entries(pilotImpact.outgoingDestinations).length > 0 && (
                                            <div className="hidden md:block absolute -left-16 top-1/2 w-8 h-0.5 bg-slate-300"></div>
                                        )}
                                        
                                        {Object.entries(pilotImpact.outgoingDestinations).length > 0 ? (
                                            Object.entries(pilotImpact.outgoingDestinations)
                                                .sort((a, b) => (b[1] ) - (a[1] ))
                                                .map(([dest, count]) => (
                                                    <div key={dest} className={`relative ${dest === 'Retirement' ? 'bg-purple-50 border-purple-100' : 'bg-orange-50 border-orange-100'} border rounded-lg p-3 flex justify-between items-center shadow-sm`}>
                                                        {/* Horizontal line extending left to the vertical line */}
                                                        <div className="hidden md:block absolute top-1/2 -left-8 w-8 h-0.5 bg-slate-300"></div>
                                                        <span className={`text-sm font-medium ${dest === 'Retirement' ? 'text-purple-900' : 'text-orange-900'}`}>{dest}</span>
                                                        <span className={`${dest === 'Retirement' ? 'bg-purple-200 text-purple-800' : 'bg-orange-200 text-orange-800'} text-xs font-bold px-2 py-1 rounded-full`}>{count}</span>
                                                    </div>
                                                ))
                                        ) : (
                                            <div className="text-sm text-slate-400 text-center italic py-4">No outgoing pilots</div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        )}

        {/* Overall AE Summary Table */}
        {categoryChanges && categoryChanges.length > 0 && (
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between mb-4 gap-4">
                    <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                        <BarChart2 size={20} className="text-blue-600"/>
                        Overall Category Changes
                    </h3>
                    
                    {/* Filters */}
                    <div className="flex flex-wrap gap-2">
                        <select 
                            className="text-sm border border-slate-300 rounded-md px-2 py-1 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                            value={filterBase}
                            onChange={(e) => setFilterBase(e.target.value)}
                        >
                            <option value="">All Bases</option>
                            {filterOptions.bases.map(b => <option key={b} value={b}>{b}</option>)}
                        </select>
                        <select 
                            className="text-sm border border-slate-300 rounded-md px-2 py-1 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                            value={filterFleet}
                            onChange={(e) => setFilterFleet(e.target.value)}
                        >
                            <option value="">All Fleets</option>
                            {filterOptions.fleets.map(f => <option key={f} value={f}>{f}</option>)}
                        </select>
                        <select 
                            className="text-sm border border-slate-300 rounded-md px-2 py-1 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                            value={filterSeat}
                            onChange={(e) => setFilterSeat(e.target.value)}
                        >
                            <option value="">All Seats</option>
                            {filterOptions.seats.map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                        {(filterBase || filterFleet || filterSeat) && (
                            <button 
                                onClick={() => { setFilterBase(''); setFilterFleet(''); setFilterSeat(''); }}
                                className="text-sm text-slate-500 hover:text-slate-700 underline px-2 py-1"
                            >
                                Clear
                            </button>
                        )}
                    </div>
                    
                    <div className="flex items-center gap-2 mt-2 md:mt-0">
                        <input 
                            type="checkbox" 
                            id="showSupIns" 
                            checked={showSupIns} 
                            onChange={(e) => setShowSupIns(e.target.checked)}
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                        />
                        <label htmlFor="showSupIns" className="text-sm text-slate-600 cursor-pointer">
                            Show SUP/INS
                        </label>
                    </div>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                        <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-200">
                            <tr>
                                <th className="px-4 py-3">Category</th>
                                <th className="px-4 py-3 text-center">Current Count</th>
                                <th className="px-4 py-3 text-center">New Count</th>
                                <th className="px-4 py-3 text-center">Difference</th>
                                <th className="px-4 py-3 text-center">Retirements</th>
                                <th 
                                    className="px-4 py-3 text-center cursor-pointer hover:bg-slate-100 hover:text-blue-600 transition-colors select-none"
                                    onClick={() => handleSort('mostJunior')}
                                    title="Click to sort"
                                >
                                    <div className="flex items-center justify-center gap-1">
                                        <span>Most Junior Pilot</span>
                                        {sortConfig?.key === 'mostJunior' ? (
                                            <span className="text-blue-600">{sortConfig.direction === 'asc' ? <ChevronUp size={14} /> : <ChevronDown size={14} />}</span>
                                        ) : (
                                            <span className="text-slate-300">↕</span>
                                        )}
                                    </div>
                                </th>
                                <th 
                                    className="px-4 py-3 text-center cursor-pointer hover:bg-slate-100 hover:text-blue-600 transition-colors select-none"
                                    onClick={() => handleSort('projectedSeniority')}
                                    title="Click to sort"
                                >
                                    <div className="flex items-center justify-center gap-1">
                                        <span>Projected Seniority</span>
                                        {sortConfig?.key === 'projectedSeniority' ? (
                                            <span className="text-blue-600">{sortConfig.direction === 'asc' ? <ChevronUp size={14} /> : <ChevronDown size={14} />}</span>
                                        ) : (
                                            <span className="text-slate-300">↕</span>
                                        )}
                                    </div>
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {filteredCategoryChanges && filteredCategoryChanges.length > 0 ? (
                                filteredCategoryChanges.map((item, index) => (
                                    <tr key={item.category || `category-${index}`} className="hover:bg-slate-50 transition-colors">
                                        <td className="px-4 py-3 text-slate-700">
                                            <div className="font-medium">{item.category || 'Unknown'}</div>
                                            {item.maxConversionDate && (
                                                <div className="text-xs text-slate-400 font-normal mt-0.5">
                                                    {new Date(item.maxConversionDate).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                                                </div>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-center text-slate-600">{item.before}</td>
                                        <td className="px-4 py-3 text-center text-slate-600">{item.after}</td>
                                        <td className={`px-4 py-3 text-center font-bold ${item.diff > 0 ? 'text-green-600' : item.diff < 0 ? 'text-red-600' : 'text-slate-400'}`}>
                                            {item.diff > 0 ? '+' : ''}{item.diff !== 0 ? item.diff : '-'}
                                        </td>
                                        <td className="px-4 py-3 text-center text-slate-600">
                                            {item.retirements > 0 ? (
                                                <span className="text-orange-600 font-medium">-{item.retirements}</span>
                                            ) : '-'}
                                        </td>
                                        <td className="px-4 py-3 text-center text-slate-600">{item.mostJunior > 0 ? item.mostJunior : '-'}</td>
                                        <td className="px-4 py-3 text-center text-slate-600">
                                            {item.after > 0 ? (
                                                <div className="flex flex-col items-center">
                                                    <span><strong>{item.projectedRank}</strong> / {item.after}</span>
                                                    <span className={`text-xs font-medium ${
                                                        (item.projectedRank / item.after) * 100 > 100 
                                                            ? 'text-red-600' 
                                                            : 'text-green-600'
                                                    }`}>
                                                        {((item.projectedRank / item.after) * 100).toFixed(1)}%
                                                    </span>
                                                </div>
                                            ) : '-'}
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                                        No categories match the selected filters.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        )}

    </div>
  );
};

export default AEAnalysis;
