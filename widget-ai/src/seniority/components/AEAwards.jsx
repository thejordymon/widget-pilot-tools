import React, { useState, useEffect, useMemo } from 'react';
import { dataService } from '../services/DataService';
import { maskEmployeeId } from '../utils/employeeIdPrivacy';
import { Loader2, Search, Calendar } from 'lucide-react';

export default function AEAwards({ initialAeData }) {
  const [awardDates, setAwardDates] = useState([]);
  const [selectedDate, setSelectedDate] = useState('');
  const [aeData, setAeData] = useState(initialAeData || []);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [datesLoading, setDatesLoading] = useState(true);
  const [datesError, setDatesError] = useState(null);
  const [dataError, setDataError] = useState(null);
  const [datesRetry, setDatesRetry] = useState(0);
  const [dataRetry, setDataRetry] = useState(0);

  useEffect(() => {
    let active = true;
    const fetchDates = async () => {
      setDatesLoading(true);
      setDatesError(null);
      try {
      const dates = await dataService.fetchAEAwardDates();
      if (!active) return;
      setAwardDates(dates);
      if (dates.length > 0) {
        // If we have initial data and its date is in the list, use it
        if (initialAeData && initialAeData.length > 0 && dates.includes(initialAeData[0].awardDate)) {
          setSelectedDate(initialAeData[0].awardDate);
        } else {
          setSelectedDate(dates[0]);
        }
      } else {
        setSelectedDate('');
        setAeData([]);
      }
      } catch {
        if (!active) return;
        setAwardDates([]);
        setSelectedDate('');
        setAeData([]);
        setDatesError("We couldn't load live AE award dates from Supabase. No backup data is being used.");
      } finally {
        if (active) setDatesLoading(false);
      }
    };
    fetchDates();
    return () => { active = false; };
  }, [initialAeData, datesRetry]);

  useEffect(() => {
    let active = true;
    const fetchData = async () => {
      setDataError(null);
      if (!selectedDate) {
        setIsLoading(false);
        return;
      }
      
      // If the selected date matches the initial data's date, we don't need to fetch
      if (initialAeData && initialAeData.length > 0 && initialAeData[0].awardDate === selectedDate) {
        setAeData(initialAeData);
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      setAeData([]);
      try {
        const data = await dataService.fetchAEDataByDate(selectedDate);
        if (active) setAeData(data);
      } catch {
        if (!active) return;
        setAeData([]);
        setDataError("We couldn't load live AE awards for this date from Supabase. No backup data is being used.");
      } finally {
        if (active) setIsLoading(false);
      }
    };

    fetchData();
    return () => { active = false; };
  }, [selectedDate, initialAeData, dataRetry]);

  const filteredData = useMemo(() => {
    if (!searchQuery) return aeData;
    const query = searchQuery.toLowerCase();
    return aeData.filter(d => 
      (d.name && d.name.toLowerCase().includes(query)) ||
      (d.employeeId && d.employeeId.toLowerCase().includes(query)) ||
      (d.category && d.category.toLowerCase().includes(query)) ||
      (d.previousCategory && d.previousCategory.toLowerCase().includes(query))
    );
  }, [aeData, searchQuery]);

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
      <div className="p-6 border-b border-slate-200 bg-slate-50 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
            <Calendar className="text-blue-600" size={24} />
            AE Awards Data
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            View tabulated AE award data for a specific award date.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative">
            <select
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="appearance-none w-full sm:w-48 pl-4 pr-10 py-2 bg-white border border-slate-300 text-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-sm font-medium"
              disabled={isLoading || datesLoading || awardDates.length === 0}
            >
              {awardDates.length === 0 && <option value="">No dates available</option>}
              {awardDates.map(date => (
                <option key={date} value={date}>{date}</option>
              ))}
            </select>
            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-slate-500">
              <svg className="fill-current h-4 w-4" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20">
                <path d="M9.293 12.95l.707.707L15.657 8l-1.414-1.414L10 10.828 5.757 6.586 4.343 8z" />
              </svg>
            </div>
          </div>

          <div className="relative">
            <input
              type="text"
              placeholder="Search name, ID, category..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full sm:w-64 pl-9 pr-4 py-2 bg-white border border-slate-300 text-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-sm"
            />
            <Search className="absolute left-3 top-2.5 text-slate-400 w-4 h-4" />
          </div>
        </div>
      </div>

      <div className="overflow-x-auto overflow-y-auto max-h-[600px]">
        {datesError || dataError ? (
          <div role="alert" className="m-6 rounded-lg border border-red-200 bg-red-50 p-5 text-red-800">
            <h3 className="font-semibold">Live AE data unavailable</h3>
            <p className="mt-2 text-sm">{datesError || dataError}</p>
            <button type="button"
              onClick={() => datesError ? setDatesRetry(value => value + 1) : setDataRetry(value => value + 1)}
              className="mt-4 rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
              Retry live AE data
            </button>
          </div>
        ) : isLoading || datesLoading ? (
          <div className="flex justify-center items-center p-12">
            <Loader2 className="animate-spin text-blue-600" size={32} />
            <span className="ml-3 text-slate-500 font-medium">Loading award data...</span>
          </div>
        ) : filteredData.length === 0 ? (
          <div className="p-12 text-center text-slate-500">
            {searchQuery ? "No awards match your search." : "No award data available for this date."}
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10">
              <tr className="bg-slate-100 border-b border-slate-200 text-slate-600 text-xs uppercase tracking-wider">
                <th className="p-4 font-semibold">Name</th>
                <th className="p-4 font-semibold">Employee ID</th>
                <th className="p-4 font-semibold">Seniority #</th>
                <th className="p-4 font-semibold">Awarded Category</th>
                <th className="p-4 font-semibold">Bypass Award</th>
                <th className="p-4 font-semibold">Training Month</th>
                <th className="p-4 font-semibold">Conversion Date</th>
                <th className="p-4 font-semibold">Previous Category</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredData.map((award, idx) => (
                <tr key={`${award.employeeId}-${idx}`} className="hover:bg-slate-50 transition-colors">
                  <td className="p-4 font-medium text-slate-900">{award.name || '-'}</td>
                  <td className="p-4 text-slate-600 font-mono">{maskEmployeeId(award.employeeId)}</td>
                  <td className="p-4 text-slate-600">{award.seniorityNumber || '-'}</td>
                  <td className="p-4 text-slate-900 font-medium">{award.category || '-'}</td>
                  <td className="p-4 text-slate-600">
                    {award.bypassAward ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-amber-100 text-amber-800">
                        Yes
                      </span>
                    ) : (
                      <span className="text-slate-400">No</span>
                    )}
                  </td>
                  <td className="p-4 text-slate-600">{award.trainingMonth || '-'}</td>
                  <td className="p-4 text-slate-600">
                    {award.conversionDate ? new Date(award.conversionDate).toLocaleDateString() : '-'}
                  </td>
                  <td className="p-4 text-slate-600">{award.previousCategory || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      
      {!isLoading && filteredData.length > 0 && (
        <div className="p-4 border-t border-slate-200 bg-slate-50 text-xs text-slate-500 text-right">
          Showing {filteredData.length} records
        </div>
      )}
    </div>
  );
}
