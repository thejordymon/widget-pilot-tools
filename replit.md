# replit.md

## Overview

This is a React-based widget application called "widget-ai" built with Vite as the build tool. The project appears to be in early development stages, with the core infrastructure set up but minimal application logic implemented. Based on the attached assets, the application seems intended to parse and display airline crew scheduling/time data (monthly flight hours, pay calculations, vacation tracking, etc.).

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React 19.2 with JSX
- **Build Tool**: Vite (using rolldown-vite@7.2.5 for faster builds)
- **Styling**: Tailwind CSS 3.4 with PostCSS and Autoprefixer
- **Icons**: Lucide React for iconography
- **Module System**: ES Modules (type: "module" in package.json)

### Project Structure
```
widget-ai/
├── src/           # React application source code
├── public/        # Static assets
├── index.html     # Entry HTML file
├── vite.config.js # Vite configuration
├── tailwind.config.js # Tailwind CSS configuration
└── postcss.config.js  # PostCSS configuration
```

### Development Server
- Configured to run on host `0.0.0.0` port `5000`
- All hosts allowed for external access (important for Replit environment)

### Code Quality
- ESLint configured with React Hooks and React Refresh plugins
- Unused variable warnings configured to ignore capitalized variables (component pattern)

## External Dependencies

### Core Dependencies
| Package | Purpose |
|---------|---------|
| react, react-dom | UI framework |
| lucide-react | Icon library |

### Development Dependencies
| Package | Purpose |
|---------|---------|
| vite (rolldown-vite) | Build tool and dev server |
| tailwindcss | Utility-first CSS framework |
| postcss, autoprefixer | CSS processing |
| eslint + plugins | Code linting |

### Data Sources
- The attached asset file suggests integration with airline crew scheduling systems (appears to be Delta Air Lines format based on structure)
- Data includes: flight rotations, block hours, pay time calculations, vacation tracking, and bank time management
- No database or API integrations currently implemented

### PWA Expert Chat Interface
The PWA Expert tool features a modern chat interface with:
- Dark header with FileText icon and "Powered by AI" label
- Message bubbles with role labels (Assistant/You) and icons
- User messages: blue bubbles (right-aligned, rounded-br-none)
- AI responses: white bubbles with border (left-aligned, rounded-bl-none)
- Spinning loader while AI is processing
- Dark input field with embedded send button
- Auto-scroll to latest message using useRef/useEffect
- Backend API on port 3001 connects to Gemini with PWA/SRH documents
- Now includes X-day, buffer, and payback rules knowledge in system prompt

### Backend Server
- Express server running on port 3001 (`widget-ai/server.js`)
- Endpoint: POST `/api/pwa-expert` - semantic search over PWA sections with Gemini
- Endpoint: POST `/api/reroute-calculator` - multi-turn reroute pay calculations
- Vite proxy configured to forward `/api` requests to the backend
- Note: PAS Analyzer now uses local parsing (no backend API required)

### PWA Expert Semantic Search (RAG Implementation)
The PWA Expert uses a Retrieval-Augmented Generation (RAG) approach for faster, more accurate responses:
- **Markdown Sections**: PWA document split into 31 markdown sections in `widget-ai/pwa_sections/processed_markdown/`
- **Embedding Service**: `widget-ai/pwaSearchService.js` handles:
  - Loading all sections and generating embeddings using Gemini text-embedding-004
  - Caching embeddings to disk (`pwa_embeddings_cache.json`) with full-content hash validation
  - Cosine similarity search to find top 3 most relevant sections for each query
- **API Flow**:
  1. User query → Generate query embedding
  2. Find 3 most similar sections via cosine similarity
  3. Send only relevant sections to Gemini for answer generation
  4. Return answer with `sectionsSearched` metadata
- **Benefits**:
  - Much faster responses (no large PDF processing)
  - More accurate answers (focused context)
  - Cache loads instantly on server restart
- **Error Handling**:
  - Returns 503 if search not initialized, with retry logic
  - Returns "information not found" if no relevant sections match (no training fallback)

### Calculate L4 & L8 Reroute Pay Due
The Reroute Calculator tool (labeled "Calculate L4 & L8 Reroute Pay Due" in UI) features:
- Dark header with ArrowRight icon and "Powered by AI" label
- Message bubbles with role labels matching PWA Expert style
- Clear Chat button in header (appears after conversation starts)
- Spinning loader while calculating
- Dark input field with embedded send button
- Multi-step conversational flow:
  1. User pastes rotation display from iCrew → Preflight → Archived Rotation
  2. AI parses segments and outputs a table for review
  3. AI prompts for which legs were rerouted and extension status
  4. AI calculates Total Reroute Pay Due based on PWA Sections 23.L.4 and 23.L.8/9

### Payback Day Calculator
The Payback Day Calculator tool features:
- Full implementation ported from TypeScript source
- Utility functions in `widget-ai/src/paybackUtils.js`:
  - TripScenario constants (STANDARD=9hr buffer, OCEAN_CROSSING=13hr buffer)
  - BID_PERIODS_CONFIG for 12 monthly bid periods
  - calculateBackOnDuty() - main calculation function
  - calculateBankedDays() - determines days extending into next bid period
  - formatDate(), formatTime(), formatDateTime() - display helpers
- Calculator UI features:
  - Trip Release Time (datetime-local input)
  - Ocean Crossing toggle (+13hr buffer vs +9hr standard)
  - Interrupted X-Days counter (min 1)
  - Remaining Whole X-Days counter (min 0)
  - Results timeline: Release → Buffer → Payback Duration → Back On Duty
  - Overlap logic: checkbox + additional days input for overlapping X-day blocks
  - Banked Days alert when extending into next bid period
- Note: X-day and payback rule questions can now be asked via PWA Expert

### Pilot Activity Statement Analyzer
The PAS Analyzer tool features a modular architecture with local CSV parsing:
- Upload interface for CSV files from Pilot Activity Statements (DeltaNet MyPAS)
- Drag-and-drop or file browser for multiple CSV uploads
- **Local parsing using Papa.parse** (instant processing, no AI required)
- Dashboard with two views:
  - Flight Log: Consolidated flight segments across all uploaded statements with filtering
  - Pay Analytics: Annual pay analytics with charts and category breakdowns
- Key features:
  - Year-over-year comparison and monthly pay breakdown charts
  - Per-category pay distribution with pie chart visualization
  - Quality of Life metrics: Real Hourly Yield, Schedule Efficiency, Daily Value
  - Export to CSV functionality for flight log AND category detail summary
  - Filtering and sorting capabilities
- Teaser preview with sample data before user uploads their files
- Modular file structure in `widget-ai/src/pas/`:
  - `PASAnalyzer.jsx` - Main component with upload, dashboard, and teaser views
  - `PayAnalyticsView.jsx` - Pay analytics charts and metrics
  - `CSVUploader.jsx` - Drag-and-drop file upload component
  - `DataTable.jsx` - Paginated table display with sorting
  - `normalizationService.js` - Local CSV parsing (Papa.parse, no AI)
  - `csvUtils.js` - File reading and CSV export utilities
  - `types.js` - Type compatibility placeholders

### Seniority Analyzer
The Seniority Analyzer tool allows pilots to look up seniority data, upgrade projections, and AE award analysis:
- Files live in `widget-ai/src/seniority/` (all TypeScript converted to plain JSX/JS)
- Search by employee ID (exact) or name (partial, case-insensitive)
- Connects to Supabase for centralized data (env vars: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`)
- Falls back to bundled CSV data when Supabase is unavailable
- Dependencies: `@supabase/supabase-js`, `recharts`
- Wired into `App.jsx` with TrendingUp icon in sidebar
- **Admin passcode gate**: The database upload/management screen (Settings view) is gated behind a server-side passcode check. `PasscodeGate.jsx` calls `POST /api/admin/auth` with the passcode; the server verifies it against the `ADMIN_PASSCODE` secret (server-only, never sent to the browser) using constant-time comparison and returns a signed HMAC-SHA256 token (24-hr TTL). The token is stored in `sessionStorage` via `widget-ai/src/seniority/services/adminAuth.js`. All data upload calls (`/api/admin/upload/{pilots,projections,bid-data,ae-awards}`) require a valid `Authorization: Bearer <token>` header verified server-side. The old `VITE_ADMIN_PASSCODE` client-side secret is no longer used.

### Notes for Development
- Time Card Summarizer is fully functional
- PWA Expert chat interface is complete with unified design
- Reroute Calculator chat interface is complete with matching design
- Payback Day Calculator is fully functional
- Pilot Activity Statement Analyzer is fully integrated with sample data preview
- Seniority Analyzer is fully integrated with Supabase + local CSV fallback
- Home page title: "Widget Pilot Tools" with subtitle "AI Powered Tools for Widgets"