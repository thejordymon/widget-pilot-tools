import React, { useState } from 'react';
import { 
  Clock, 
  Calculator, 
  FileText, 
  ArrowRight, 
  BarChart3, 
  Plane, 
  Home, 
  Menu, 
  X, 
  Search,
  Bell,
  Settings,
  ChevronRight,
  Calendar,
  MapPin,
  Clock3
} from 'lucide-react';

export default function ActivityDashboard() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Simulated User Data
  const user = {
    name: "Alex Mercer",
    base: "ATL",
    fleet: "737",
    role: "Captain",
    lastSync: "10 mins ago"
  };

  // Simulated Recent Activity
  const recentActivity = [
    {
      id: 1,
      type: "timecard",
      icon: Clock,
      title: "Time card summarized — Feb 2026",
      desc: "78.5 hours projected for current bid period.",
      timestamp: "Today, 09:41 AM",
      color: "bg-blue-100 text-blue-700"
    },
    {
      id: 2,
      type: "payback",
      icon: Calculator,
      title: "Payback calculation",
      desc: "3 days banked for next period based on reserve duty.",
      timestamp: "Yesterday, 14:22 PM",
      color: "bg-emerald-100 text-emerald-700"
    },
    {
      id: 3,
      type: "pwa",
      icon: FileText,
      title: "PWA query: Section 23.L.4",
      desc: "Reviewed reroute pay regulations during unscheduled RON.",
      timestamp: "Feb 12, 18:05 PM",
      color: "bg-purple-100 text-purple-700"
    },
    {
      id: 4,
      type: "reroute",
      icon: ArrowRight,
      title: "Reroute Pay calculated",
      desc: "L4 reroute resulted in +2.5 hours addition.",
      timestamp: "Feb 10, 11:30 AM",
      color: "bg-amber-100 text-amber-700"
    }
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-900">
      {/* Navigation Bar */}
      <nav className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-blue-600 rounded-md flex items-center justify-center shadow-sm">
                <Plane className="w-5 h-5 text-white" />
              </div>
              <span className="font-semibold text-lg tracking-tight text-slate-800">Widget Pilot Tools</span>
            </div>
            
            <div className="hidden md:flex items-center gap-6">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input 
                  type="text" 
                  placeholder="Search tools, PWA..." 
                  className="pl-9 pr-4 py-2 bg-slate-100 border-none rounded-full text-sm focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all w-64"
                />
              </div>
              <button className="text-slate-500 hover:text-slate-700 relative">
                <Bell className="w-5 h-5" />
                <span className="absolute top-0 right-0 w-2 h-2 bg-red-500 rounded-full border border-white"></span>
              </button>
              <button className="text-slate-500 hover:text-slate-700">
                <Settings className="w-5 h-5" />
              </button>
              <div className="h-8 w-8 rounded-full bg-blue-100 border border-blue-200 flex items-center justify-center text-blue-700 font-medium text-sm">
                AM
              </div>
            </div>

            <div className="flex items-center md:hidden gap-4">
              <button className="text-slate-500">
                <Search className="w-5 h-5" />
              </button>
              <button onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)} className="text-slate-500">
                {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
              </button>
            </div>
          </div>
        </div>
      </nav>

      {/* Mobile Menu */}
      {isMobileMenuOpen && (
        <div className="md:hidden bg-white border-b border-slate-200 px-4 pt-2 pb-4 space-y-1 shadow-sm absolute w-full z-10">
          <a href="#" className="block px-3 py-2 rounded-md text-base font-medium text-blue-700 bg-blue-50 flex items-center gap-2">
            <Home className="w-5 h-5" /> Dashboard
          </a>
          <a href="#" className="block px-3 py-2 rounded-md text-base font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 flex items-center gap-2">
            <Clock className="w-5 h-5" /> Time Card Summarizer
          </a>
          <a href="#" className="block px-3 py-2 rounded-md text-base font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 flex items-center gap-2">
            <Calculator className="w-5 h-5" /> Payback Calculator
          </a>
          <a href="#" className="block px-3 py-2 rounded-md text-base font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 flex items-center gap-2">
            <FileText className="w-5 h-5" /> PWA Expert
          </a>
          <a href="#" className="block px-3 py-2 rounded-md text-base font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 flex items-center gap-2">
            <ArrowRight className="w-5 h-5" /> Reroute Calculator
          </a>
          <a href="#" className="block px-3 py-2 rounded-md text-base font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-5 h-5" /> PAS Analyzer
          </a>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        
        {/* Header Section */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight">
            Good morning, {user.role} {user.name.split(' ')[1]}.
          </h1>
          <div className="flex flex-wrap items-center gap-4 mt-3 text-sm text-slate-600">
            <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-full border border-slate-200 shadow-sm">
              <MapPin className="w-4 h-4 text-slate-400" />
              <span className="font-medium">{user.base} Base</span>
            </div>
            <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-full border border-slate-200 shadow-sm">
              <Plane className="w-4 h-4 text-slate-400" />
              <span className="font-medium">{user.fleet} Fleet</span>
            </div>
            <div className="flex items-center gap-1.5 text-slate-500 text-xs ml-auto sm:ml-0">
              <Clock3 className="w-3.5 h-3.5" />
              Synced {user.lastSync}
            </div>
          </div>
        </div>

        {/* Quick Actions Row */}
        <div className="mb-10">
          <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-4">Quick Tools</h2>
          <div className="flex overflow-x-auto pb-4 -mx-4 px-4 sm:mx-0 sm:px-0 sm:pb-0 hide-scrollbar gap-3 sm:grid sm:grid-cols-2 md:grid-cols-5">
            {[
              { icon: Clock, label: "Time Card", color: "text-blue-600", bg: "bg-blue-50" },
              { icon: Calculator, label: "Payback", color: "text-emerald-600", bg: "bg-emerald-50" },
              { icon: FileText, label: "PWA Expert", color: "text-purple-600", bg: "bg-purple-50" },
              { icon: ArrowRight, label: "Reroute Pay", color: "text-amber-600", bg: "bg-amber-50" },
              { icon: BarChart3, label: "PAS Upload", color: "text-indigo-600", bg: "bg-indigo-50" },
            ].map((tool, idx) => (
              <button 
                key={idx}
                className="flex-shrink-0 w-[120px] sm:w-auto flex flex-col items-center justify-center gap-3 p-4 bg-white rounded-xl border border-slate-200 shadow-sm hover:shadow-md hover:border-blue-200 transition-all group"
              >
                <div className={`p-3 rounded-full ${tool.bg} group-hover:scale-110 transition-transform`}>
                  <tool.icon className={`w-6 h-6 ${tool.color}`} />
                </div>
                <span className="text-sm font-medium text-slate-700 group-hover:text-slate-900">{tool.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Recent Activity Column */}
          <div className="lg:col-span-2 space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Recent Activity</h2>
              <button className="text-sm font-medium text-blue-600 hover:text-blue-700 flex items-center gap-1">
                View all <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="divide-y divide-slate-100">
                {recentActivity.map((activity, index) => (
                  <div key={activity.id} className="p-5 hover:bg-slate-50 transition-colors cursor-pointer group flex gap-4 items-start">
                    <div className={`p-2 rounded-lg shrink-0 mt-0.5 ${activity.color}`}>
                      <activity.icon className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between items-baseline mb-1">
                        <h3 className="text-sm font-semibold text-slate-900 truncate pr-4">{activity.title}</h3>
                        <span className="text-xs text-slate-500 whitespace-nowrap">{activity.timestamp}</span>
                      </div>
                      <p className="text-sm text-slate-600 line-clamp-2">{activity.desc}</p>
                    </div>
                    <div className="opacity-0 group-hover:opacity-100 self-center transition-opacity">
                      <ChevronRight className="w-5 h-5 text-slate-400" />
                    </div>
                  </div>
                ))}
              </div>
              <div className="p-4 bg-slate-50 border-t border-slate-100 text-center">
                <button className="text-sm font-medium text-slate-600 hover:text-slate-900">
                  Load older activity
                </button>
              </div>
            </div>
          </div>

          {/* Context Sidebar */}
          <div className="space-y-6">
            <h2 className="text-lg font-bold text-slate-900">Bid Period Status</h2>
            
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
              <div className="flex justify-between items-end mb-4">
                <div>
                  <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Current Period</div>
                  <div className="text-xl font-bold text-slate-900">February 2026</div>
                </div>
                <div className="text-right">
                  <div className="text-3xl font-light text-blue-600">12</div>
                  <div className="text-xs text-slate-500">days remain</div>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="mb-6">
                <div className="flex justify-between text-sm mb-2">
                  <span className="text-slate-600">Flight Hours</span>
                  <span className="font-medium text-slate-900">62.5 / 85.0</span>
                </div>
                <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full bg-blue-500 rounded-full" style={{ width: '73%' }}></div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 mb-6">
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                  <div className="text-xs text-slate-500 mb-1">Payback Days</div>
                  <div className="text-lg font-semibold text-emerald-600">3</div>
                </div>
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                  <div className="text-xs text-slate-500 mb-1">Vacation</div>
                  <div className="text-lg font-semibold text-slate-900">14 <span className="text-xs text-slate-500 font-normal">days</span></div>
                </div>
              </div>

              {/* Next Trip */}
              <div className="border-t border-slate-100 pt-5">
                <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Up Next</div>
                <div className="flex items-start gap-3">
                  <div className="bg-blue-50 text-blue-700 w-10 h-10 rounded-lg flex flex-col items-center justify-center shrink-0">
                    <span className="text-[10px] uppercase font-bold leading-none mb-0.5">Feb</span>
                    <span className="text-sm font-bold leading-none">18</span>
                  </div>
                  <div>
                    <div className="font-semibold text-slate-900">ATL → LGA → BOS</div>
                    <div className="text-sm text-slate-600 mt-0.5">Report: 06:15 Lcl</div>
                    <div className="flex items-center gap-1.5 mt-2">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-600">3-Day</span>
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-600">Trip 4402</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            
            {/* Quick Tip Widget */}
            <div className="bg-gradient-to-br from-indigo-50 to-blue-50 rounded-2xl border border-indigo-100 p-5 relative overflow-hidden">
              <div className="absolute top-0 right-0 p-4 opacity-10 pointer-events-none">
                <FileText className="w-24 h-24" />
              </div>
              <div className="relative z-10">
                <div className="flex items-center gap-2 mb-2">
                  <div className="p-1.5 bg-indigo-100 rounded-md text-indigo-700">
                    <FileText className="w-4 h-4" />
                  </div>
                  <h3 className="font-semibold text-indigo-900 text-sm">PWA Tip of the Week</h3>
                </div>
                <p className="text-sm text-indigo-800/80 mb-3 leading-relaxed">
                  Under Section 23.L.4, if you are rerouted into a day off, you are entitled to add pay or a payback day at your discretion.
                </p>
                <button className="text-sm font-medium text-indigo-700 hover:text-indigo-800 flex items-center gap-1">
                  Ask PWA Expert <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

          </div>
        </div>
      </main>

      <style dangerouslySetInnerHTML={{__html: `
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
