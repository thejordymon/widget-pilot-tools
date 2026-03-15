import React, { useState } from 'react';
import {
  Clock,
  Calculator,
  FileText,
  ArrowRight,
  BarChart3,
  Search,
  Settings,
  UserCircle
} from 'lucide-react';

export function MinimalDock() {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const tools = [
    {
      id: 'time-card',
      name: 'Time Card Summarizer',
      description: 'Sum up your time card',
      icon: Clock,
      category: 'Utility',
      color: 'text-blue-500',
      bgColor: 'bg-blue-50',
    },
    {
      id: 'payback',
      name: 'Payback Calculator',
      description: 'Determine payback days as a reserve pilot',
      icon: Calculator,
      category: 'Calculator',
      color: 'text-emerald-500',
      bgColor: 'bg-emerald-50',
    },
    {
      id: 'pwa-expert',
      name: 'PWA Expert',
      description: 'Ask anything about the Pilot Working Agreement',
      icon: FileText,
      category: 'AI',
      color: 'text-purple-500',
      bgColor: 'bg-purple-50',
    },
    {
      id: 'reroute',
      name: 'Reroute Calculator',
      description: 'Calculate L4 & L8 Reroute Pay Due',
      icon: ArrowRight,
      category: 'Calculator',
      color: 'text-orange-500',
      bgColor: 'bg-orange-50',
    },
    {
      id: 'pas-analyzer',
      name: 'PAS Analyzer',
      description: 'Upload files for flight log and pay analysis',
      icon: BarChart3,
      category: 'Analytics',
      color: 'text-indigo-500',
      bgColor: 'bg-indigo-50',
    }
  ];

  const filteredTools = tools.filter(tool =>
    tool.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    tool.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
    tool.category.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50/50 text-slate-900 font-sans selection:bg-blue-100 flex flex-col relative overflow-hidden">
      {/* Abstract Background Elements */}
      <div className="absolute top-0 inset-x-0 h-96 bg-gradient-to-b from-white to-transparent opacity-80 pointer-events-none" />
      <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] rounded-full bg-blue-100/30 blur-[100px] pointer-events-none" />
      <div className="absolute bottom-[-20%] right-[-10%] w-[50%] h-[50%] rounded-full bg-indigo-100/30 blur-[100px] pointer-events-none" />

      {/* Header */}
      <header className="px-8 py-6 flex justify-between items-center relative z-10">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white shadow-sm">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="w-5 h-5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
            </svg>
          </div>
          <span className="font-medium text-slate-800 tracking-tight">Widget Pilot Tools</span>
        </div>
        <div className="flex items-center gap-4">
          <button className="text-slate-400 hover:text-slate-700 transition-colors p-2 rounded-full hover:bg-slate-100/50">
            <Settings className="w-5 h-5" />
          </button>
          <button className="text-slate-400 hover:text-slate-700 transition-colors p-2 rounded-full hover:bg-slate-100/50">
            <UserCircle className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col items-center justify-center relative z-10 px-4 -mt-16">
        
        {/* Search / Command */}
        <div className="w-full max-w-xl mb-16">
          <div className="relative group">
            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
              <Search className="h-5 w-5 text-slate-400 group-focus-within:text-blue-500 transition-colors" />
            </div>
            <input
              type="text"
              className="block w-full pl-11 pr-4 py-4 bg-white/60 backdrop-blur-md border border-slate-200/60 rounded-2xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500/50 transition-all shadow-sm hover:bg-white/80 focus:bg-white text-lg"
              placeholder="Search tools, calculators, or ask PWA..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <div className="absolute right-4 top-1/2 -translate-y-1/2">
                <kbd className="hidden sm:inline-block px-2 py-1 bg-slate-100 border border-slate-200 rounded text-xs text-slate-500 font-medium">
                  ESC
                </kbd>
              </div>
            )}
          </div>
        </div>

        {/* Dock Area */}
        <div className="relative">
          <div className="flex flex-wrap justify-center gap-4 md:gap-8 max-w-5xl mx-auto items-end">
            {filteredTools.length > 0 ? (
              filteredTools.map((tool, index) => {
                const isHovered = hoveredIndex === index;
                const isAdjacent = hoveredIndex !== null && Math.abs(hoveredIndex - index) === 1;
                
                let scale = 'scale-100';
                let zIndex = 'z-0';
                let translateY = 'translate-y-0';
                
                if (isHovered) {
                  scale = 'scale-[1.2]';
                  zIndex = 'z-20';
                  translateY = '-translate-y-6';
                } else if (isAdjacent) {
                  scale = 'scale-[1.05]';
                  zIndex = 'z-10';
                  translateY = '-translate-y-2';
                }

                return (
                  <button
                    key={tool.id}
                    className={`relative flex flex-col items-center group transition-all duration-300 ease-out ${scale} ${zIndex} ${translateY}`}
                    onMouseEnter={() => setHoveredIndex(index)}
                    onMouseLeave={() => setHoveredIndex(null)}
                  >
                    {/* Tool Icon */}
                    <div className={`w-20 h-20 md:w-24 md:h-24 rounded-3xl bg-white shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-slate-100 flex items-center justify-center transition-all duration-300 ease-out group-hover:shadow-[0_20px_40px_rgb(0,0,0,0.08)] group-hover:border-slate-200`}>
                      <div className={`p-4 rounded-2xl ${tool.bgColor} transition-transform duration-300 group-hover:scale-110`}>
                        <tool.icon className={`w-8 h-8 md:w-10 md:h-10 ${tool.color}`} strokeWidth={1.5} />
                      </div>
                    </div>

                    {/* Labels (visible on hover) */}
                    <div className={`absolute top-full mt-4 flex flex-col items-center pointer-events-none transition-all duration-200 w-48 text-center ${isHovered ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-2'}`}>
                      <span className="text-sm font-semibold text-slate-800 mb-1 leading-tight">{tool.name}</span>
                      <span className="text-xs text-slate-500 font-medium mb-2">{tool.description}</span>
                      <span className={`text-[10px] uppercase tracking-wider font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600`}>
                        {tool.category}
                      </span>
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="flex flex-col items-center justify-center py-12 text-slate-400 w-full">
                <Search className="w-12 h-12 mb-4 opacity-20" />
                <p className="text-lg font-medium text-slate-500">No tools found</p>
                <p className="text-sm">Try adjusting your search query</p>
              </div>
            )}
          </div>
          
          {/* Subtle reflection/shelf under the dock */}
          {filteredTools.length > 0 && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 w-3/4 h-24 bg-gradient-to-t from-slate-100/50 to-transparent blur-xl pointer-events-none -z-10 rounded-[100%]" />
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="py-6 text-center relative z-10 mt-auto">
        <p className="text-xs text-slate-400 font-medium">© {new Date().getFullYear()} Widget Pilot Tools. All systems nominal.</p>
      </footer>
    </div>
  );
}

export default MinimalDock;