import React from 'react';
import Calculator from './components/Calculator';
import RuleAssistant from './components/RuleAssistant';
import { ShieldCheck } from 'lucide-react';

const App: React.FC = () => {
  return (
    <div className="min-h-screen bg-slate-100 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-8">
        
        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between pb-6 border-b border-slate-200">
          <div>
            <h1 className="text-3xl font-bold text-slate-900 tracking-tight">
              Crew Scheduling Tools
            </h1>
            <p className="text-slate-500 mt-1">
              Reserve pilot duty and payback calculator
            </p>
          </div>
          <div className="mt-4 md:mt-0 flex items-center gap-2 bg-white px-4 py-2 rounded-full shadow-sm border border-slate-200">
            <ShieldCheck className="w-5 h-5 text-green-600" />
            <span className="text-sm font-medium text-slate-700">Contract Compliant 2025</span>
          </div>
        </header>

        {/* Content Grid */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-8 items-start">
          
          {/* Main Calculator Column */}
          <div className="xl:col-span-2">
            <Calculator />
          </div>

          {/* AI Assistant Column */}
          <div className="xl:col-span-1 space-y-6">
            <div className="bg-gradient-to-br from-indigo-600 to-blue-700 rounded-xl p-6 text-white shadow-lg">
              <h3 className="font-bold text-lg mb-2">Need Clarification?</h3>
              <p className="text-blue-100 text-sm mb-4">
                Contract rules for IA, GS, and Reroutes can be complex. Ask our AI assistant to explain the specifics of your situation.
              </p>
            </div>
            <RuleAssistant />
          </div>
        </div>

        {/* Footer */}
        <footer className="text-center text-slate-400 text-sm pt-8">
          <p>© 2025 Crew Tools Inc. • Not an official company document • Verify with Scheduling</p>
        </footer>
      </div>
    </div>
  );
};

export default App;
