import React, { useState } from 'react';
import { 
  Clock, 
  Calculator, 
  FileText, 
  ArrowRight, 
  BarChart3, 
  Plane, 
  Wifi, 
  Battery, 
  Signal, 
  Activity, 
  AlertCircle
} from 'lucide-react';

const tools = [
  {
    id: 'time-card',
    name: 'Time Card Summarizer',
    description: 'Sum up your time card',
    icon: Clock,
    status: 'ONLINE',
    statusColor: 'text-green-400',
    color: 'border-blue-500/50',
    glow: 'shadow-[0_0_15px_rgba(59,130,246,0.2)]',
    size: 'col-span-1 md:col-span-2 row-span-1'
  },
  {
    id: 'payback',
    name: 'Payback Day Calculator',
    description: 'Determine payback days as a reserve pilot',
    icon: Calculator,
    status: 'STANDBY',
    statusColor: 'text-yellow-400',
    color: 'border-orange-500/50',
    glow: 'shadow-[0_0_15px_rgba(249,115,22,0.2)]',
    size: 'col-span-1 md:col-span-1 row-span-2'
  },
  {
    id: 'pwa',
    name: 'PWA Expert',
    description: 'Ask anything about the Pilot Working Agreement',
    icon: FileText,
    status: 'ONLINE',
    statusColor: 'text-green-400',
    color: 'border-emerald-500/50',
    glow: 'shadow-[0_0_15px_rgba(16,185,129,0.2)]',
    size: 'col-span-1 md:col-span-2 row-span-1'
  },
  {
    id: 'reroute',
    name: 'Reroute Calculator',
    description: 'Calculate L4 & L8 Reroute Pay Due',
    icon: ArrowRight,
    status: 'SYS CHK',
    statusColor: 'text-blue-400',
    color: 'border-indigo-500/50',
    glow: 'shadow-[0_0_15px_rgba(99,102,241,0.2)]',
    size: 'col-span-1 md:col-span-1 row-span-1'
  },
  {
    id: 'pas',
    name: 'PAS Analyzer',
    description: 'Upload Pilot Activity Statement files for flight log and pay analysis',
    icon: BarChart3,
    status: 'ONLINE',
    statusColor: 'text-green-400',
    color: 'border-purple-500/50',
    glow: 'shadow-[0_0_15px_rgba(168,85,247,0.2)]',
    size: 'col-span-1 md:col-span-2 row-span-1'
  }
];

export function CommandCenter() {
  const [activeTool, setActiveTool] = useState<string | null>(null);
  const [time, setTime] = useState('14:22:05Z');

  // Simple clock effect
  React.useEffect(() => {
    const timer = setInterval(() => {
      const d = new Date();
      setTime(`${d.getUTCHours().toString().padStart(2, '0')}:${d.getUTCMinutes().toString().padStart(2, '0')}:${d.getUTCSeconds().toString().padStart(2, '0')}Z`);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-300 font-mono flex flex-col relative overflow-hidden">
      {/* Background grid pattern */}
      <div 
        className="absolute inset-0 z-0 opacity-10"
        style={{
          backgroundImage: `linear-gradient(rgba(51, 65, 85, 0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(51, 65, 85, 0.5) 1px, transparent 1px)`,
          backgroundSize: '40px 40px'
        }}
      />
      
      {/* HUD overlays */}
      <div className="absolute top-0 left-0 w-full h-full pointer-events-none z-0 overflow-hidden">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] border border-slate-800 rounded-full opacity-20"></div>
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] border border-slate-800 rounded-full opacity-20"></div>
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[400px] h-[400px] border border-slate-800 rounded-full opacity-20"></div>
        <div className="absolute top-0 bottom-0 left-1/2 border-l border-slate-800 opacity-20"></div>
        <div className="absolute left-0 right-0 top-1/2 border-t border-slate-800 opacity-20"></div>
      </div>

      {/* Top Navigation / CDU Buttons */}
      <header className="relative z-10 border-b border-slate-800 bg-slate-950/80 backdrop-blur-sm p-4">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center space-x-3">
            <div className="h-10 w-10 rounded bg-slate-900 border border-slate-700 flex items-center justify-center shadow-[inset_0_0_10px_rgba(0,0,0,0.5)]">
              <Plane className="w-6 h-6 text-cyan-400" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-widest text-slate-100 uppercase">WGT // FMS SYS</h1>
              <div className="text-xs text-slate-500 tracking-widest">WIDGET PILOT TOOLS - V2.4.1</div>
            </div>
          </div>
          
          <div className="flex items-center space-x-4 text-xs">
            <div className="flex flex-col items-end border-r border-slate-800 pr-4">
              <span className="text-slate-500">SYS TIME</span>
              <span className="text-cyan-400 font-bold">{time}</span>
            </div>
            <div className="flex space-x-3">
              <div className="flex items-center space-x-1">
                <Wifi className="w-4 h-4 text-green-500" />
                <span className="text-green-500">DLK</span>
              </div>
              <div className="flex items-center space-x-1">
                <Activity className="w-4 h-4 text-cyan-500" />
                <span className="text-cyan-500">GPS</span>
              </div>
            </div>
          </div>
        </div>

        {/* Mode Selectors */}
        <div className="max-w-6xl mx-auto mt-6 flex overflow-x-auto hide-scrollbar space-x-2 pb-2">
          {['INIT/REF', 'RTE', 'DEP/ARR', 'TOOLS', 'LEGS', 'HOLD', 'PROG', 'EXEC'].map((btn, i) => (
            <button 
              key={btn}
              className={`px-4 py-2 border rounded text-xs font-bold tracking-wider whitespace-nowrap transition-colors
                ${btn === 'TOOLS' 
                  ? 'bg-slate-800 border-cyan-500 text-cyan-400 shadow-[0_0_10px_rgba(6,182,212,0.3)]' 
                  : 'bg-slate-900 border-slate-700 text-slate-400 hover:bg-slate-800 hover:text-slate-300'}`}
            >
              {btn}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 relative z-10 p-4 md:p-8 max-w-6xl mx-auto w-full">
        <div className="mb-6 flex justify-between items-end border-b border-slate-800 pb-2">
          <h2 className="text-lg text-slate-400 tracking-widest uppercase flex items-center">
            <Signal className="w-4 h-4 mr-2 text-cyan-500" />
            Active Instruments
          </h2>
          <div className="text-xs text-slate-500">PG 1/1</div>
        </div>

        {/* Asymmetric Cockpit Layout */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 auto-rows-min">
          {tools.map((tool) => (
            <button
              key={tool.id}
              onClick={() => setActiveTool(tool.id)}
              className={`
                relative text-left p-6 rounded-lg bg-slate-900/80 backdrop-blur-md border ${tool.color} ${tool.glow}
                transition-all duration-300 hover:bg-slate-800 group overflow-hidden
                ${tool.size}
                ${activeTool === tool.id ? 'ring-2 ring-cyan-500 bg-slate-800' : ''}
              `}
            >
              {/* Scanline effect */}
              <div className="absolute inset-0 bg-gradient-to-b from-transparent via-white/5 to-transparent h-[200%] -translate-y-1/2 group-hover:animate-[scan_2s_linear_infinite] pointer-events-none" />
              
              <div className="flex justify-between items-start mb-4 relative z-10">
                <div className={`p-3 rounded border border-slate-700 bg-slate-950 shadow-[inset_0_0_8px_rgba(0,0,0,0.8)]`}>
                  <tool.icon className="w-6 h-6 text-slate-300 group-hover:text-white transition-colors" />
                </div>
                <div className="flex flex-col items-end">
                  <div className="flex items-center space-x-2">
                    <div className={`w-2 h-2 rounded-full bg-current ${tool.statusColor} shadow-[0_0_5px_currentColor] animate-pulse`} />
                    <span className={`text-[10px] font-bold tracking-widest ${tool.statusColor}`}>{tool.status}</span>
                  </div>
                  <span className="text-[10px] text-slate-500 mt-1 uppercase">ID: {tool.id.substring(0, 4)}</span>
                </div>
              </div>
              
              <div className="space-y-2 relative z-10">
                <h3 className="text-lg font-bold text-slate-200 tracking-wide uppercase group-hover:text-white">
                  {tool.name}
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed max-w-[90%]">
                  {tool.description}
                </p>
              </div>

              {/* Decorative technical elements */}
              <div className="absolute bottom-2 right-2 text-[8px] text-slate-600 tracking-widest">
                VER {Math.floor(Math.random() * 9)}.{Math.floor(Math.random() * 9)}
              </div>
              <div className="absolute top-2 left-2 w-4 h-4 border-t border-l border-slate-700 opacity-50"></div>
              <div className="absolute top-2 right-2 w-4 h-4 border-t border-r border-slate-700 opacity-50"></div>
              <div className="absolute bottom-2 left-2 w-4 h-4 border-b border-l border-slate-700 opacity-50"></div>
            </button>
          ))}
          
          {/* Decorative empty panel space filler */}
          <div className="col-span-1 border border-slate-800/50 bg-slate-900/30 rounded-lg p-6 flex flex-col items-center justify-center opacity-50">
             <AlertCircle className="w-8 h-8 text-slate-700 mb-2" />
             <span className="text-xs text-slate-600 tracking-widest uppercase">SYS OFFLINE</span>
             <span className="text-[10px] text-slate-700 mt-1">AVAILABLE PORT</span>
          </div>
        </div>
      </main>
      
      {/* Bottom status bar */}
      <footer className="border-t border-slate-800 bg-slate-950 p-2 z-10">
        <div className="max-w-6xl mx-auto flex justify-between items-center text-[10px] text-slate-500 uppercase tracking-widest">
          <div className="flex space-x-4">
            <span className="flex items-center"><Battery className="w-3 h-3 mr-1 text-green-500" /> PWR: NORM</span>
            <span>DATALINK: CONNECTED</span>
          </div>
          <div>MSG: NO MESSAGES</div>
        </div>
      </footer>

      <style dangerouslySetInnerHTML={{__html: `
        @keyframes scan {
          from { transform: translateY(-50%); }
          to { transform: translateY(0%); }
        }
        .hide-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .hide-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
      `}} />
    </div>
  );
}

export default CommandCenter;
