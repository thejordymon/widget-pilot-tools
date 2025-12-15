import React, { useState, useEffect } from 'react';
import { 
  Plane, 
  Calendar, 
  Clock, 
  AlertCircle, 
  CheckCircle2, 
  PiggyBank,
  Ship,
  ArrowDown,
  Plus,
  Info
} from 'lucide-react';
import { TripScenario, CalculationResult } from '../types';
import { calculateBackOnDuty, calculateBankedDays, formatDateTime, formatTime, formatDate } from '../utils/timeCalculations';

const Calculator: React.FC = () => {
  const [releaseTime, setReleaseTime] = useState<string>('');
  const [scenario, setScenario] = useState<TripScenario>(TripScenario.STANDARD);
  const [interruptedDays, setInterruptedDays] = useState<number>(1);
  const [remainingDays, setRemainingDays] = useState<number>(0);
  const [result, setResult] = useState<CalculationResult | null>(null);

  // New states for overlap logic
  const [hasOverlap, setHasOverlap] = useState(false);
  const [overlapDays, setOverlapDays] = useState(1);

  // Set default time to current time on mount
  useEffect(() => {
    const now = new Date();
    // Format for datetime-local input: YYYY-MM-DDTHH:mm
    const localIsoString = new Date(now.getTime() - (now.getTimezoneOffset() * 60000)).toISOString().slice(0, 16);
    setReleaseTime(localIsoString);
  }, []);

  useEffect(() => {
    if (releaseTime && interruptedDays >= 1 && remainingDays >= 0) {
      const calc = calculateBackOnDuty(releaseTime, scenario, interruptedDays, remainingDays);
      setResult(calc);
    } else {
      setResult(null);
    }
  }, [releaseTime, scenario, interruptedDays, remainingDays]);

  // Reset overlap when primary inputs change to prevent stale logic
  useEffect(() => {
    setHasOverlap(false);
    setOverlapDays(1);
  }, [releaseTime, scenario, interruptedDays, remainingDays]);

  // Calculate final time if overlap exists
  const finalBackOnDutyTime = result && hasOverlap 
    ? new Date(result.backOnDutyTime.getTime() + (overlapDays * 24 * 60 * 60 * 1000))
    : null;

  // Calculate dynamic banking values
  let displayBankedDays = 0;
  let displayNextBidPeriodName: string | null = null;

  if (result) {
    if (hasOverlap && finalBackOnDutyTime) {
      const banking = calculateBankedDays(result.restStartTime, finalBackOnDutyTime);
      displayBankedDays = banking.bankedDays;
      displayNextBidPeriodName = banking.nextBidPeriodName;
    } else {
      displayBankedDays = result.bankedDays;
      displayNextBidPeriodName = result.nextBidPeriodName;
    }
  }

  return (
    <div className="bg-white rounded-xl shadow-lg border border-slate-200 overflow-hidden">
      <div className="bg-blue-600 p-6 text-white">
        <h2 className="text-xl font-semibold flex items-center gap-2">
          <Plane className="w-6 h-6" />
          Payback Day Calculator
        </h2>
        <p className="text-blue-100 text-sm mt-1">
          Determine when you're back on reserve status after flying on an X-day.
        </p>
      </div>

      <div className="p-6 grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Input Section */}
        <div className="space-y-6">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Trip Release Time (Local)
            </label>
            <input
              type="datetime-local"
              value={releaseTime}
              onChange={(e) => setReleaseTime(e.target.value)}
              className="w-full p-3 bg-slate-700 border border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-white placeholder-slate-400 shadow-sm [color-scheme:dark]"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Trip Scenario
            </label>
            <div className="space-y-4">
              
              {/* Ocean Crossing Toggle */}
              <div 
                className={`p-3 rounded-lg border transition-all ${
                  scenario === TripScenario.OCEAN_CROSSING
                    ? 'border-blue-500 bg-blue-50 ring-1 ring-blue-500' 
                    : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                 <div className="overflow-hidden">
                   <label className="flex items-center cursor-pointer group select-none w-full">
                      <input 
                        type="checkbox"
                        checked={scenario === TripScenario.OCEAN_CROSSING}
                        onChange={(e) => setScenario(e.target.checked ? TripScenario.OCEAN_CROSSING : TripScenario.STANDARD)}
                        className="w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500 cursor-pointer"
                      />
                      <span className="ml-3 text-sm font-medium text-slate-700 group-hover:text-slate-900 flex items-center gap-2">
                         Ocean Crossing
                         <span className="text-xs text-blue-600 font-medium bg-blue-100 px-1.5 py-0.5 rounded">13h buffer</span>
                      </span>
                   </label>
                 </div>
              </div>

              {/* Late Ops Note */}
              <div className="flex items-start gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-600">
                <Info className="w-5 h-5 text-slate-400 flex-shrink-0" />
                <p>
                  If you (reserve pilot) flew into an X-day due to late operations or if your IA or GS was cancelled, your X-day(s) will begin immediately upon release.
                </p>
              </div>

            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Interrupted X-Days
              </label>
              <div className="flex items-center">
                <button 
                   onClick={() => setInterruptedDays(Math.max(1, interruptedDays - 1))}
                   className="w-10 h-10 rounded-l-lg border border-slate-600 bg-slate-800 hover:bg-slate-700 text-white transition-colors"
                >-</button>
                <input
                  type="number"
                  min="1"
                  value={interruptedDays}
                  onChange={(e) => setInterruptedDays(Math.max(1, parseInt(e.target.value) || 1))}
                  className="w-full h-10 text-center border-y border-slate-600 bg-slate-700 text-white focus:ring-0 outline-none"
                />
                <button 
                   onClick={() => setInterruptedDays(interruptedDays + 1)}
                   className="w-10 h-10 rounded-r-lg border border-slate-600 bg-slate-800 hover:bg-slate-700 text-white transition-colors"
                >+</button>
              </div>
              <p className="text-xs text-slate-500 mt-1">X-days touched by the trip</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Remaining Whole X-Days
              </label>
              <div className="flex items-center">
                <button 
                   onClick={() => setRemainingDays(Math.max(0, remainingDays - 1))}
                   className="w-10 h-10 rounded-l-lg border border-slate-600 bg-slate-800 hover:bg-slate-700 text-white transition-colors"
                >-</button>
                <input
                  type="number"
                  min="0"
                  value={remainingDays}
                  onChange={(e) => setRemainingDays(Math.max(0, parseInt(e.target.value) || 0))}
                  className="w-full h-10 text-center border-y border-slate-600 bg-slate-700 text-white focus:ring-0 outline-none"
                />
                <button 
                   onClick={() => setRemainingDays(remainingDays + 1)}
                   className="w-10 h-10 rounded-r-lg border border-slate-600 bg-slate-800 hover:bg-slate-700 text-white transition-colors"
                >+</button>
              </div>
              <p className="text-xs text-slate-500 mt-1">In same X-day block (e.g. you flew a GS on the first 2 days of a 4 day block of x days. You would select 2)</p>
            </div>
          </div>
        </div>

        {/* Results Section */}
        <div className="bg-slate-50 rounded-xl p-6 border border-slate-200 flex flex-col justify-between">
          {!result ? (
            <div className="flex flex-col items-center justify-center h-full text-slate-400">
              <AlertCircle className="w-12 h-12 mb-2 opacity-50" />
              <p>Enter trip details to calculate</p>
            </div>
          ) : (
            <div className="space-y-6">
              
              {/* Timeline Items */}
              <div className="relative pl-8 border-l-2 border-slate-200 space-y-8">
                {/* Step 1: Release */}
                <div className="relative">
                  <div className="absolute -left-[41px] bg-slate-200 p-1.5 rounded-full ring-4 ring-slate-50">
                     <Plane className="w-4 h-4 text-slate-600" />
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Trip Release</h4>
                    <p className="text-lg font-medium text-slate-900">{formatDateTime(result.releaseTime)}</p>
                  </div>
                </div>

                {/* Step 2: Buffer */}
                <div className="relative">
                  <div className="absolute -left-[41px] bg-orange-100 p-1.5 rounded-full ring-4 ring-slate-50">
                     <Clock className="w-4 h-4 text-orange-600" />
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Rest Buffer Period</h4>
                    <p className="text-slate-700">
                      {result.bufferHours === 0 
                        ? "Immediate Start" 
                        : `+${result.bufferHours} hours (${scenario === TripScenario.OCEAN_CROSSING ? 'Ocean' : 'Standard'})`}
                    </p>
                    <p className="text-sm text-slate-500 mt-1">
                      X-Day clock starts at {formatTime(result.restStartTime)} on {formatDate(result.restStartTime)}
                    </p>
                  </div>
                </div>

                {/* Step 3: Payback Duration */}
                <div className="relative">
                  <div className="absolute -left-[41px] bg-indigo-100 p-1.5 rounded-full ring-4 ring-slate-50">
                     <Calendar className="w-4 h-4 text-indigo-600" />
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Payback Duration</h4>
                    <p className="text-slate-900 text-lg font-medium">{result.totalOffHours} Hours</p>
                    <p className="text-sm text-slate-500">
                       ({result.interruptedDays} interrupted + {result.remainingDays} remaining) × 24h
                    </p>
                  </div>
                </div>
              </div>

              {/* Initial Back On Duty Result */}
              <div className={`border rounded-lg p-5 mt-4 transition-all ${hasOverlap ? 'bg-slate-50 border-slate-200' : 'bg-green-50 border-green-200'}`}>
                <div className="flex items-start gap-4">
                  <div className={`${hasOverlap ? 'bg-slate-200' : 'bg-green-100'} p-2 rounded-full`}>
                    <CheckCircle2 className={`w-6 h-6 ${hasOverlap ? 'text-slate-500' : 'text-green-600'}`} />
                  </div>
                  <div>
                    <h4 className={`${hasOverlap ? 'text-slate-700' : 'text-green-800'} font-semibold mb-1`}>
                      {hasOverlap ? 'Initial Back On Duty' : 'Back On Duty'}
                    </h4>
                    <p className={`text-3xl font-bold ${hasOverlap ? 'text-slate-700' : 'text-green-700'}`}>
                      {formatTime(result.backOnDutyTime)}
                    </p>
                    <p className={`${hasOverlap ? 'text-slate-600' : 'text-green-700'} font-medium`}>
                      {formatDate(result.backOnDutyTime)}
                    </p>
                    {!hasOverlap && (
                      <div className="mt-3 flex items-center text-xs text-green-600 gap-1 bg-green-100/50 w-fit px-2 py-1 rounded">
                        <Clock className="w-3 h-3" />
                        Reserve status resumes automatically
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Overlap Logic Section */}
              <div className="mt-6 border-t border-slate-200 pt-6">
                <label className="flex items-start gap-3 cursor-pointer group">
                  <div className="mt-1 relative">
                    <input 
                      type="checkbox"
                      checked={hasOverlap}
                      onChange={(e) => setHasOverlap(e.target.checked)}
                      className="peer w-5 h-5 text-blue-600 rounded border-gray-300 focus:ring-blue-500 cursor-pointer appearance-none border checked:bg-blue-600"
                    />
                    <CheckCircle2 className="w-5 h-5 text-white absolute top-0 left-0 opacity-0 peer-checked:opacity-100 pointer-events-none" />
                  </div>
                  <span className="text-slate-700 font-medium group-hover:text-blue-600 transition-colors select-none text-sm">
                    Does this new back on duty time, due to the payback days, now overlap with your next X-day block?
                  </span>
                </label>

                {hasOverlap && (
                  <div className="mt-4 pl-8 border-l-2 border-dashed border-slate-300 ml-2.5 space-y-6">
                    {/* Visual Connector */}
                    <div className="relative">
                      <div className="absolute -left-[43px] bg-slate-100 p-1.5 rounded-full ring-4 ring-white border border-slate-200">
                         <ArrowDown className="w-4 h-4 text-slate-500" />
                      </div>
                      
                      {/* Input for overlap days */}
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-2">
                          How many days are in this whole block of x-days? (not just overlapped)
                        </label>
                        <div className="flex items-center max-w-[200px]">
                          <button 
                            onClick={() => setOverlapDays(Math.max(1, overlapDays - 1))}
                            className="w-10 h-10 rounded-l-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-600 transition-colors"
                          >-</button>
                          <input
                            type="number"
                            min="1"
                            value={overlapDays}
                            onChange={(e) => setOverlapDays(Math.max(1, parseInt(e.target.value) || 1))}
                            className="w-full h-10 text-center border-y border-slate-300 bg-slate-700 text-white focus:ring-0 outline-none"
                          />
                          <button 
                            onClick={() => setOverlapDays(overlapDays + 1)}
                            className="w-10 h-10 rounded-r-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-600 transition-colors"
                          >+</button>
                        </div>
                        <p className="text-xs text-slate-500 mt-2">
                           This adds {overlapDays * 24} hours to the schedule.
                        </p>
                      </div>
                    </div>

                    {/* Final Result Card */}
                    {finalBackOnDutyTime && (
                      <div className="relative">
                        <div className="absolute -left-[43px] bg-green-100 p-1.5 rounded-full ring-4 ring-white border border-green-200 top-1/2 -translate-y-1/2">
                           <Plus className="w-4 h-4 text-green-600" />
                        </div>
                        <div className="bg-green-600 text-white rounded-lg p-5 shadow-lg relative overflow-hidden">
                           <div className="absolute top-0 right-0 p-4 opacity-10">
                              <Calendar className="w-24 h-24 text-white" />
                           </div>
                           <div className="relative z-10">
                              <h4 className="text-green-100 font-medium mb-1 uppercase tracking-wider text-xs">Final Adjusted Return</h4>
                              <p className="text-4xl font-bold text-white">
                                {formatTime(finalBackOnDutyTime)}
                              </p>
                              <p className="text-green-50 font-medium text-lg mt-1">
                                {formatDate(finalBackOnDutyTime)}
                              </p>
                              <div className="mt-4 pt-4 border-t border-green-500/50 flex items-center justify-between text-sm text-green-100">
                                 <span>Total Shift: {(result.totalOffHours) + (overlapDays * 24)} Hours</span>
                              </div>
                           </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Banked Days Alert */}
              {displayBankedDays > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-5 relative overflow-hidden">
                   <div className="absolute top-0 right-0 p-4 opacity-10">
                      <PiggyBank className="w-16 h-16 text-amber-600" />
                   </div>
                   <div className="flex items-start gap-4 relative z-10">
                      <div className="bg-amber-100 p-2 rounded-full">
                         <PiggyBank className="w-6 h-6 text-amber-700" />
                      </div>
                      <div>
                         <h4 className="text-amber-900 font-bold text-lg">
                           {displayBankedDays} Day{displayBankedDays > 1 ? 's' : ''} Banked
                         </h4>
                         <p className="text-amber-800 text-sm mt-1">
                            Your payback period extends into the <strong>{displayNextBidPeriodName}</strong> bid period. 
                            Instead of shifting schedule, these days are added to your bank.
                         </p>
                      </div>
                   </div>
                </div>
              )}

            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Calculator;