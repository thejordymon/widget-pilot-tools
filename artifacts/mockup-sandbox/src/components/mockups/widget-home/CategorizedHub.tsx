import React, { useState } from 'react';
import { 
  Clock, 
  Calculator, 
  FileText, 
  ArrowRight, 
  BarChart3, 
  Plane, 
  Search, 
  Star, 
  Sparkles,
  ChevronRight,
  Bell,
  Menu
} from 'lucide-react';

// --- Mock Data ---

type Category = 'Calculators' | 'AI Assistants' | 'Analytics';

interface Tool {
  id: string;
  title: string;
  description: string;
  icon: React.ElementType;
  category: Category;
  lastUsed: string;
  isFavorite: boolean;
  color: string;
  gradient: string;
  badge?: string;
}

const TOOLS: Tool[] = [
  {
    id: 'tcs',
    title: 'Time Card Summarizer',
    description: 'Sum up your time card quickly and accurately.',
    icon: Clock,
    category: 'Calculators',
    lastUsed: '2 days ago',
    isFavorite: true,
    color: 'text-blue-500',
    gradient: 'from-blue-500 to-cyan-400',
  },
  {
    id: 'pdc',
    title: 'Payback Day Calculator',
    description: 'Determine payback days as a reserve pilot.',
    icon: Calculator,
    category: 'Calculators',
    lastUsed: '1 week ago',
    isFavorite: false,
    color: 'text-indigo-500',
    gradient: 'from-indigo-500 to-blue-500',
  },
  {
    id: 'rrc',
    title: 'Reroute Calculator',
    description: 'Calculate L4 & L8 Reroute Pay Due.',
    icon: ArrowRight,
    category: 'Calculators',
    lastUsed: '3 days ago',
    isFavorite: false,
    color: 'text-violet-500',
    gradient: 'from-violet-500 to-purple-500',
  },
  {
    id: 'pwa',
    title: 'PWA Expert',
    description: 'Ask anything about the Pilot Working Agreement.',
    icon: FileText,
    category: 'AI Assistants',
    lastUsed: 'Just now',
    isFavorite: true,
    color: 'text-emerald-500',
    gradient: 'from-emerald-500 to-teal-400',
    badge: 'AI Powered',
  },
  {
    id: 'pas',
    title: 'PAS Analyzer',
    description: 'Upload Pilot Activity Statement files for flight log and pay analysis.',
    icon: BarChart3,
    category: 'Analytics',
    lastUsed: 'Yesterday',
    isFavorite: false,
    color: 'text-amber-500',
    gradient: 'from-amber-500 to-orange-400',
  }
];

const CATEGORY_STYLES = {
  'Calculators': {
    bg: 'bg-slate-50',
    border: 'border-slate-200',
    titleColor: 'text-slate-800'
  },
  'AI Assistants': {
    bg: 'bg-emerald-50/50',
    border: 'border-emerald-100',
    titleColor: 'text-emerald-900'
  },
  'Analytics': {
    bg: 'bg-amber-50/50',
    border: 'border-amber-100',
    titleColor: 'text-amber-900'
  }
};

// --- Components ---

export default function CategorizedHub() {
  const [searchQuery, setSearchQuery] = useState('');
  const [hoveredTool, setHoveredTool] = useState<string | null>(null);

  const filteredTools = TOOLS.filter(tool => 
    tool.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
    tool.description.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const favorites = filteredTools.filter(t => t.isFavorite);
  const calculators = filteredTools.filter(t => t.category === 'Calculators');
  const aiAssistants = filteredTools.filter(t => t.category === 'AI Assistants');
  const analytics = filteredTools.filter(t => t.category === 'Analytics');

  const ToolCard = ({ tool }: { tool: Tool }) => {
    const Icon = tool.icon;
    const isHovered = hoveredTool === tool.id;

    return (
      <div 
        className="relative group bg-white rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition-all duration-300 overflow-hidden cursor-pointer flex"
        onMouseEnter={() => setHoveredTool(tool.id)}
        onMouseLeave={() => setHoveredTool(null)}
        onClick={() => console.log(`Launch ${tool.title}`)}
      >
        {/* Left Gradient Accent */}
        <div className={`w-1.5 h-full absolute left-0 top-0 bg-gradient-to-b ${tool.gradient} opacity-80 group-hover:opacity-100 transition-opacity`} />
        
        <div className="flex-1 p-5 pl-6 flex items-center gap-4">
          <div className={`p-3 rounded-lg bg-slate-50 ${tool.color}`}>
            <Icon size={24} />
          </div>
          
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-1">
              <h3 className="font-semibold text-slate-900">{tool.title}</h3>
              {tool.badge && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-xs font-medium">
                  <Sparkles size={12} />
                  {tool.badge}
                </span>
              )}
            </div>
            <p className="text-sm text-slate-500 line-clamp-1">{tool.description}</p>
          </div>
          
          {/* Action Area */}
          <div className="flex flex-col items-end justify-center min-w-[120px]">
            <div className={`flex items-center gap-1 text-sm font-medium ${isHovered ? tool.color : 'text-slate-400'} transition-colors`}>
              <span>Launch</span>
              <ChevronRight size={16} className={`transform transition-transform ${isHovered ? 'translate-x-1' : ''}`} />
            </div>
            
            {/* Reveal on hover info */}
            <div className={`text-xs text-slate-400 mt-1 transition-all duration-300 overflow-hidden ${isHovered ? 'h-4 opacity-100' : 'h-0 opacity-0'}`}>
              Last used {tool.lastUsed}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-100 font-sans flex flex-col">
      {/* Top Navigation */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center gap-3">
              <div className="bg-blue-600 p-2 rounded-lg text-white">
                <Plane size={20} className="transform -rotate-45" />
              </div>
              <span className="text-lg font-bold text-slate-900 tracking-tight">Widget Pilot Tools</span>
            </div>
            
            <div className="flex items-center gap-4">
              <button className="text-slate-500 hover:text-slate-700 transition-colors relative">
                <Bell size={20} />
                <span className="absolute top-0 right-0 w-2 h-2 bg-red-500 rounded-full border border-white"></span>
              </button>
              <div className="h-8 w-8 rounded-full bg-gradient-to-tr from-blue-500 to-indigo-500 text-white flex items-center justify-center font-semibold shadow-sm border border-slate-200 cursor-pointer">
                JD
              </div>
              <button className="md:hidden text-slate-500 hover:text-slate-700">
                <Menu size={24} />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 pb-16">
        
        {/* Search Header */}
        <div className="bg-white border-b border-slate-200 shadow-sm z-10 relative">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
            <h1 className="text-3xl font-bold text-slate-900 mb-2">Welcome back, Captain.</h1>
            <p className="text-slate-500 mb-6">Access all your essential tools and calculators in one place.</p>
            
            <div className="relative max-w-2xl">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Search className="h-5 w-5 text-slate-400" />
              </div>
              <input
                type="text"
                className="block w-full pl-10 pr-3 py-3 border border-slate-300 rounded-xl leading-5 bg-slate-50 placeholder-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 sm:text-sm transition-all shadow-sm"
                placeholder="Search tools, calculators, or ask a question..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-col">
          {/* Favorites Section */}
          {favorites.length > 0 && (
            <section className="bg-white border-b border-slate-200 py-8">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex items-center gap-2 mb-4 text-slate-800">
                  <Star size={20} className="text-amber-400 fill-amber-400" />
                  <h2 className="text-xl font-semibold">Favorites</h2>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {favorites.map(tool => (
                    <ToolCard key={`fav-${tool.id}`} tool={tool} />
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* Calculators Section */}
          {calculators.length > 0 && (
            <section className={`${CATEGORY_STYLES['Calculators'].bg} border-b ${CATEGORY_STYLES['Calculators'].border} py-10`}>
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="mb-6">
                  <h2 className={`text-xl font-semibold ${CATEGORY_STYLES['Calculators'].titleColor}`}>Calculators</h2>
                  <p className="text-slate-500 text-sm mt-1">Tools for managing your pay and schedule</p>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {calculators.map(tool => (
                    <ToolCard key={tool.id} tool={tool} />
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* AI Assistants Section */}
          {aiAssistants.length > 0 && (
            <section className={`${CATEGORY_STYLES['AI Assistants'].bg} border-b ${CATEGORY_STYLES['AI Assistants'].border} py-10`}>
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="mb-6">
                  <div className="flex items-center gap-2">
                    <h2 className={`text-xl font-semibold ${CATEGORY_STYLES['AI Assistants'].titleColor}`}>AI Assistants</h2>
                    <Sparkles size={18} className="text-emerald-500" />
                  </div>
                  <p className="text-slate-600 text-sm mt-1">Smart tools powered by artificial intelligence</p>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {aiAssistants.map(tool => (
                    <ToolCard key={tool.id} tool={tool} />
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* Analytics Section */}
          {analytics.length > 0 && (
            <section className={`${CATEGORY_STYLES['Analytics'].bg} border-b ${CATEGORY_STYLES['Analytics'].border} py-10`}>
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="mb-6">
                  <h2 className={`text-xl font-semibold ${CATEGORY_STYLES['Analytics'].titleColor}`}>Analytics</h2>
                  <p className="text-slate-600 text-sm mt-1">Insights and deep dives into your flight data</p>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {analytics.map(tool => (
                    <ToolCard key={tool.id} tool={tool} />
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* Empty State for Search */}
          {filteredTools.length === 0 && (
            <div className="max-w-7xl mx-auto px-4 py-16 text-center">
              <div className="inline-flex justify-center items-center w-16 h-16 rounded-full bg-slate-100 mb-4">
                <Search size={24} className="text-slate-400" />
              </div>
              <h3 className="text-lg font-medium text-slate-900">No tools found</h3>
              <p className="text-slate-500 mt-1">We couldn't find anything matching "{searchQuery}"</p>
              <button 
                onClick={() => setSearchQuery('')}
                className="mt-4 text-blue-600 hover:text-blue-700 font-medium"
              >
                Clear search
              </button>
            </div>
          )}

        </div>
      </main>
    </div>
  );
}
