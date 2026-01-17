
import React, { useState } from 'react';
import { Send, Sparkles, Download, ListChecks, ArrowRight, Loader2, PlaneTakeoff } from 'lucide-react';
import { CSVData, AnalysisResult } from '../types';
import { analyzeCSVData } from '../services/geminiService';
import { downloadCSV } from '../utils/csvUtils';
import DataTable from './DataTable';

interface AnalysisViewProps {
  mergedData: CSVData;
}

const AnalysisView: React.FC<AnalysisViewProps> = ({ mergedData }) => {
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);

  const handleAnalyze = async () => {
    if (!prompt.trim()) return;
    setLoading(true);
    try {
      const analysis = await analyzeCSVData(mergedData.headers, mergedData.rows, prompt);
      setResult(analysis);
    } catch (error) {
      console.error("Analysis failed", error);
      alert("Analysis failed. Try a more specific question about your flight activity.");
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadAnalysisData = () => {
    if (result?.suggestedData && result.suggestedHeaders) {
      downloadCSV(result.suggestedData, result.suggestedHeaders, 'pilot_activity_report.csv');
    }
  };

  const suggestedPrompts = [
    "Summarize my total block vs credit hours by month",
    "Check for per diem discrepancies",
    "List all high-credit pairings",
    "Audit my overtime and premium pay",
    "Compare flight time across different aircraft types"
  ];

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
        <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2 mb-4">
          <Sparkles className="text-indigo-600" size={20} />
          Intelligent Flight Analysis
        </h2>
        <div className="relative">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ask about your pay credits, block hours, or specific trips..."
            className="w-full p-4 pr-12 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none min-h-[100px] resize-none text-slate-700 bg-slate-50/50"
          />
          <button
            onClick={handleAnalyze}
            disabled={loading || !prompt}
            className="absolute bottom-4 right-4 p-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:bg-slate-300 disabled:cursor-not-allowed transition-all shadow-md active:scale-95"
          >
            {loading ? <Loader2 className="animate-spin" size={20} /> : <Send size={20} />}
          </button>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <span className="text-xs font-medium text-slate-400 uppercase tracking-tighter self-center mr-1">Suggested:</span>
          {suggestedPrompts.map(tag => (
            <button 
              key={tag}
              onClick={() => setPrompt(tag)}
              className="px-3 py-1 bg-slate-100 hover:bg-indigo-50 text-slate-600 hover:text-indigo-600 rounded-full text-xs font-medium border border-slate-200 transition-colors"
            >
              {tag}
            </button>
          ))}
        </div>
      </div>

      {result && (
        <div className="space-y-6 animate-in fade-in duration-500">
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
            <h3 className="text-md font-bold text-slate-800 mb-3 flex items-center gap-2">
              <PlaneTakeoff size={18} className="text-indigo-500" />
              Activity Audit Summary
            </h3>
            <p className="text-slate-600 leading-relaxed whitespace-pre-wrap">{result.summary}</p>
            
            <div className="mt-6">
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                <h4 className="text-sm font-bold text-slate-700 mb-2">Detailed Insights</h4>
                <ul className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2">
                  {result.keyInsights.map((insight, i) => (
                    <li key={i} className="flex gap-2 text-sm text-slate-600">
                      <ArrowRight size={14} className="text-indigo-500 shrink-0 mt-1" />
                      {insight}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {result.suggestedData && result.suggestedData.length > 0 && (
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-md font-bold text-slate-800">Generated Report</h3>
                <button
                  onClick={handleDownloadAnalysisData}
                  className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-medium transition-all shadow-sm active:scale-95"
                >
                  <Download size={16} />
                  Download Analysis CSV
                </button>
              </div>
              <DataTable 
                headers={result.suggestedHeaders || Object.keys(result.suggestedData[0])} 
                rows={result.suggestedData} 
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default AnalysisView;
