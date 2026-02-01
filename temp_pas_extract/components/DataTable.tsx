
import React, { useState, useEffect } from 'react';
import { CSVRow } from '../types';
import { ChevronDown } from 'lucide-react';

interface DataTableProps {
  headers: string[];
  rows: CSVRow[];
  initialRows?: number;
}

const DataTable: React.FC<DataTableProps> = ({ headers, rows, initialRows = 50 }) => {
  const [visibleCount, setVisibleCount] = useState(initialRows);

  // Reset visibility when dataset changes significantly
  useEffect(() => {
    setVisibleCount(initialRows);
  }, [rows.length, initialRows]);

  const displayRows = rows.slice(0, visibleCount);
  const hasMore = rows.length > visibleCount;

  const handleShowMore = () => {
    setVisibleCount(prev => Math.min(prev + 50, rows.length));
  };

  if (rows.length === 0) return null;

  return (
    <div className="w-full flex flex-col gap-4">
      <div className="w-full overflow-x-auto border border-slate-200 rounded-xl shadow-sm bg-white">
        <table className="w-full text-left border-collapse">
          <thead className="bg-slate-50 border-b border-slate-200 sticky top-0 z-10">
            <tr>
              {headers.map((header) => (
                <th key={header} className="px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wider min-w-[100px] whitespace-nowrap bg-slate-50 text-center">
                  {header.replace(/([A-Z])/g, ' $1').trim()} {/* Simple camelCase to Title separation */}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {displayRows.map((row, idx) => (
              <tr key={idx} className="hover:bg-slate-50/50 transition-colors group">
                {headers.map((header) => (
                  <td key={header} className="px-4 py-3 text-sm text-slate-700 whitespace-nowrap text-center">
                    {row[header]?.toString() || '-'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      
      {hasMore && (
        <div className="flex justify-center">
          <button 
            onClick={handleShowMore}
            className="flex items-center gap-2 px-6 py-2 bg-white border border-slate-200 hover:border-indigo-300 hover:text-indigo-600 rounded-full text-sm font-medium shadow-sm transition-all"
          >
            Show More ({rows.length - visibleCount} remaining)
            <ChevronDown size={16} />
          </button>
        </div>
      )}
      
      <div className="text-center text-xs text-slate-400">
        Showing {displayRows.length} of {rows.length} records
      </div>
    </div>
  );
};

export default DataTable;
