import React, { useState, useEffect } from 'react';
import { seniorityRequest } from '../services/seniorityApi';
import { Loader2, Search, Calendar } from 'lucide-react';

export default function AEAwards() {
  const [awardDates, setAwardDates] = useState([]);
  const [selectedDate, setSelectedDate] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    // Reset feedback when starting a new external request.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setError(null);
    seniorityRequest('/award-dates', {}, { signal: controller.signal }).then(({ dates }) => {
      if (controller.signal.aborted) return;
      setAwardDates(dates);
      setSelectedDate(current => dates.includes(current) ? current : dates[0] || '');
      if (!dates.length) setIsLoading(false);
    }, failure => {
      if (!controller.signal.aborted) { setError(failure.message); setIsLoading(false); }
    });
    return () => controller.abort();
  }, [retry]);
  useEffect(() => {
    if (!selectedDate) return;
    const controller = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsLoading(true); setError(null); setResult(null);
    const timer = setTimeout(() => {
      seniorityRequest('/awards', { date: selectedDate, query: searchQuery, page }, { signal: controller.signal })
        .then(data => { if (!controller.signal.aborted) setResult(data); },
          failure => { if (!controller.signal.aborted) setError(failure.message); })
        .finally(() => { if (!controller.signal.aborted) setIsLoading(false); });
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [selectedDate, searchQuery, page, retry]);
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 bg-slate-50 p-6 md:flex-row md:items-center">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold text-slate-800"><Calendar size={24} className="text-blue-600" />AE Awards Data</h2>
          <p className="mt-1 text-sm text-slate-500">View tabulated AE award data for a specific award date.</p>
          <p className="mt-1 text-xs text-slate-500">Employee IDs are masked. Enter a full 6-digit ID to search.</p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <select aria-label="AE award date" value={selectedDate} disabled={!awardDates.length}
            onChange={event => { setSelectedDate(event.target.value); setPage(1); }}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-slate-700">
            {!awardDates.length && <option value="">No dates available</option>}
            {awardDates.map(date => <option key={date} value={date}>{date}</option>)}
          </select>
          <div className="relative">
            <input type="search" aria-label="Search AE awards" placeholder="Search name, full ID, category..."
              maxLength={80} value={searchQuery} onChange={event => { setSearchQuery(event.target.value); setPage(1); }}
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-4 text-slate-700 sm:w-64" />
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          </div>
        </div>
      </div>
      {error ? <div role="alert" className="m-6 rounded-lg border border-red-200 bg-red-50 p-5 text-red-800">
        <p>{error} No backup data is being used.</p>
        <button type="button" onClick={() => setRetry(value => value + 1)} className="mt-4 rounded-lg bg-red-700 px-4 py-2 text-white">Retry live AE data</button>
      </div> : isLoading ? <div role="status" className="flex items-center justify-center gap-2 p-12 text-slate-500">
        <Loader2 className="animate-spin" size={20} />Loading live awards…
      </div> : !result?.rows.length ? <div className="p-12 text-center text-slate-400">
        {searchQuery ? 'No awards match your search.' : 'No award data available for this date.'}
      </div> : <>
        <div className="max-h-[600px] overflow-auto">
          <table className="w-full border-collapse text-left">
            <thead className="sticky top-0 z-10">
              <tr className="border-b border-slate-200 bg-slate-100 text-xs uppercase tracking-wider text-slate-600">
                {['Name', 'Employee ID', 'Seniority #', 'Awarded Category', 'Bypass Award', 'Training Month', 'Conversion Date', 'Previous Category']
                  .map(label => <th key={label} className="p-4 font-semibold">{label}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {result.rows.map(award => <tr key={award.rowKey} className="transition-colors hover:bg-slate-50">
                <td className="p-4 font-medium text-slate-900">{award.name || '-'}</td>
                <td className="p-4 font-mono text-slate-600">{award.employeeId || '-'}</td>
                <td className="p-4 text-slate-600">{award.seniorityNumber || '-'}</td>
                <td className="p-4 font-medium text-slate-900">{award.category || '-'}</td>
                <td className="p-4 text-slate-600">{award.bypassAward ? 'Yes' : 'No'}</td>
                <td className="p-4 text-slate-600">{award.trainingMonth || '-'}</td>
                <td className="p-4 text-slate-600">{award.conversionDate ? new Date(award.conversionDate).toLocaleDateString() : '-'}</td>
                <td className="p-4 text-slate-600">{award.previousCategory || '-'}</td>
              </tr>)}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-slate-200 p-4 text-sm text-slate-600">
          <button type="button" disabled={page <= 1} onClick={() => setPage(value => value - 1)}
            className="rounded-lg border px-3 py-2 disabled:opacity-40">Previous</button>
          <span>Page {page} of {Math.max(1, Math.ceil(result.total / result.pageSize))} · {result.total} awards</span>
          <button type="button" disabled={page * result.pageSize >= result.total} onClick={() => setPage(value => value + 1)}
            className="rounded-lg border px-3 py-2 disabled:opacity-40">Next</button>
        </div>
      </>}
    </div>
  );
}
