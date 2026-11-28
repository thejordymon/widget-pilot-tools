import React from 'react';
import { useSeniorityAnalysis } from '../services/seniorityApi';
import AnalysisState from './AnalysisState';
import { getRetirementStats } from '../utils/dataProcessor';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine, CartesianGrid, Line, Legend } from 'recharts';
import { Calendar, TrendingUp, Award, Clock } from 'lucide-react';

// eslint-disable-next-line react-refresh/only-export-components
export const calculateRetirementAnalysis = ({ pilot, allPilots }) => {
  const derive = fn => fn();
  const stats = derive(() => {
    return getRetirementStats(pilot, allPilots);
  }, [pilot, allPilots]);

  const milestones = derive(() => {
    if (!stats || !stats.chartData?.length) return [];
    const now = new Date();
    return [1, 3, 5, 10].map(years => {
      const targetDate = new Date(now);
      targetDate.setFullYear(now.getFullYear() + years);
      const targetTs = targetDate.getTime();

      const snapshot = stats.chartData.reduce((prev, curr) =>
        Math.abs(curr.timestamp - targetTs) < Math.abs(prev.timestamp - targetTs) ? curr : prev
      );

      const retirements = allPilots.filter(p =>
        p.seniorityNumber < pilot.seniorityNumber &&
        p.retireDate &&
        p.retireDate >= now &&
        p.retireDate <= targetDate
      ).length;

      const beyondRetirement = targetDate > stats.retireDate;

      return { years, seniority: snapshot?.seniority, seniorityPercent: snapshot?.seniorityPercent, retirements, beyondRetirement };
    });
  }, [stats, allPilots, pilot]);

  return { stats, milestones, seniorityNumber: pilot.seniorityNumber };
};

const RetirementAnalysis = () => {
  const state = useSeniorityAnalysis('retirement');
  if (!state.model) return <AnalysisState state={state} />;
  const { stats, milestones, seniorityNumber } = state.model;
  if (!stats) return null;

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden mb-8">
      <div className="bg-slate-50 p-6 border-b border-slate-200">
        <h3 className="text-lg font-bold text-slate-800 flex items-center">
          <TrendingUp className="w-5 h-5 mr-2 text-blue-600" />
          Career Trajectory & Retirement
        </h3>
        <p className="text-sm text-slate-500 mt-1">
          Projection based on mandatory retirements of pilots senior to you.
        </p>
      </div>

      <div className="p-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Left Column: Stats */}
          <div className="space-y-6">
            
            {/* Time Remaining */}
            <div className="bg-blue-50/50 rounded-xl p-5 border border-blue-100">
              <div className="flex items-center gap-3 mb-2">
                <div className="p-2 bg-blue-100 text-blue-600 rounded-lg">
                  <Clock size={20} />
                </div>
                <span className="text-sm font-semibold text-slate-500 uppercase">Time to Retirement</span>
              </div>
              <div className="text-3xl font-bold text-slate-900">
                {stats.timeRemaining.years}<span className="text-base font-medium text-slate-500">y</span>{" "}
                {stats.timeRemaining.months}<span className="text-base font-medium text-slate-500">m</span>{" "}
                {stats.timeRemaining.days}<span className="text-base font-medium text-slate-500">d</span>
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Scheduled Date: {stats.retireDate.toLocaleDateString()}
              </div>
            </div>

            {/* Projected Seniority */}
            <div className="bg-indigo-50/50 rounded-xl p-5 border border-indigo-100">
              <div className="flex items-center gap-3 mb-2">
                <div className="p-2 bg-indigo-100 text-indigo-600 rounded-lg">
                  <Award size={20} />
                </div>
                <span className="text-sm font-semibold text-slate-500 uppercase">Final Seniority</span>
              </div>
              <div className="flex items-baseline gap-2">
                 <span className="text-3xl font-bold text-slate-900">#{stats.projectedFinalSeniority}</span>
                 <span className="text-xs text-green-600 font-medium">+{stats.totalSeniorRetirements} spots</span>
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Projected rank at mandatory retirement age.
              </div>
            </div>

            {/* Avg Progression */}
            <div className="bg-emerald-50/50 rounded-xl p-5 border border-emerald-100">
              <div className="flex items-center gap-3 mb-2">
                <div className="p-2 bg-emerald-100 text-emerald-600 rounded-lg">
                  <TrendingUp size={20} />
                </div>
                <span className="text-sm font-semibold text-slate-500 uppercase">Avg Progression</span>
              </div>
              <div className="text-3xl font-bold text-slate-900">
                {stats.avgProgression}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Seniority numbers gained per year on average.
              </div>
            </div>

          </div>

          {/* Right Column: Chart */}
          <div className="lg:col-span-2 flex flex-col">
            <h4 className="text-sm font-semibold text-slate-500 uppercase mb-4">Projected Seniority Progression</h4>
            <div className="flex-1 min-h-[300px] w-full bg-white rounded-lg border border-slate-100 p-2 shadow-sm">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={stats.chartData} margin={{ top: 10, right: 30, left: 10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorSen" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.2}/>
                      <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis 
                    dataKey="date" 
                    tick={{fontSize: 10, fill: '#64748b'}} 
                    interval="preserveStartEnd"
                    minTickGap={30}
                  />
                  {/* Left Axis: Seniority Number (Reversed: 1 is top, 15000 is bottom) */}
                  <YAxis 
                    yAxisId="left"
                    reversed 
                    domain={['dataMin - 100', 'dataMax + 100']}
                    tick={{fontSize: 10, fill: '#64748b'}} 
                    width={40}
                  />
                  {/* Right Axis: Percentage (Standard: 0 bottom, 100 top) */}
                  <YAxis 
                    yAxisId="right"
                    orientation="right"
                    domain={[0, 100]}
                    unit="%"
                    tick={{fontSize: 10, fill: '#16a34a'}} 
                    width={40}
                  />
                  <Tooltip 
                    contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                    labelStyle={{ color: '#64748b', fontSize: '12px' }}
                    formatter={(value, name) => {
                       if (name === 'Seniority Percent') return [`${value}%`, 'Seniority %'];
                       return [`#${value}`, 'Rank'];
                    }}
                  />
                  <Legend 
                     verticalAlign="top" 
                     height={36} 
                     iconType="circle"
                     wrapperStyle={{ fontSize: '12px' }}
                  />
                  <Area 
                    yAxisId="left"
                    type="monotone" 
                    dataKey="seniority" 
                    stroke="#2563eb" 
                    strokeWidth={2}
                    fillOpacity={1} 
                    fill="url(#colorSen)" 
                    name="Rank (Reversed)"
                    animationDuration={1500}
                  />
                  <Line 
                    yAxisId="right"
                    type="monotone" 
                    dataKey="seniorityPercent" 
                    stroke="#16a34a" 
                    strokeWidth={2}
                    dot={false}
                    name="Seniority Percent"
                    animationDuration={1500}
                  />
                  <ReferenceLine 
                    yAxisId="left"
                    y={seniorityNumber}
                    stroke="#94a3b8" 
                    strokeDasharray="3 3" 
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <p className="text-xs text-center text-slate-400 mt-3">
              Chart shows expected seniority number improvement (Rank) and list position % over time.
            </p>
          </div>
        </div>

        {/* Seniority Milestones Strip */}
        {milestones.length > 0 && (
          <div className="mt-8 pt-6 border-t border-slate-100">
            <h4 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-4">Seniority Milestones</h4>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {milestones.map(({ years, seniority, seniorityPercent, retirements, beyondRetirement }) => (
                <div
                  key={years}
                  className={`rounded-xl p-4 border ${beyondRetirement ? 'bg-slate-50 border-slate-200 opacity-50' : 'bg-white border-slate-200 shadow-sm'}`}
                >
                  <div className="text-xs font-bold text-blue-600 uppercase tracking-wide mb-3">
                    +{years} {years === 1 ? 'Year' : 'Years'}
                  </div>

                  {beyondRetirement ? (
                    <p className="text-xs text-slate-400 italic">Beyond your scheduled retirement.</p>
                  ) : (
                    <div className="space-y-3">
                      <div>
                        <div className="text-2xl font-bold text-slate-800">#{seniority}</div>
                        <div className="text-xs text-slate-500">Projected rank</div>
                      </div>
                      <div>
                        <div className="text-lg font-semibold text-green-600">{seniorityPercent}%</div>
                        <div className="text-xs text-slate-500">List position</div>
                      </div>
                      <div className="pt-2 border-t border-slate-100">
                        <div className="text-sm font-semibold text-slate-700">+{retirements} <span className="text-xs font-normal text-slate-500">retirements ahead</span></div>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
            <p className="text-xs text-slate-400 mt-3">Projections based on mandatory retirements only. Actual movement may vary.</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default RetirementAnalysis;