// Vite's SSR build compiles these existing JSX modules for Node. Only pure
// calculation exports are used here; components do not run on the server.
export { calculatePilotStats } from '../src/seniority/components/PilotStats.jsx';
export { calculateRetirementAnalysis } from '../src/seniority/components/RetirementAnalysis.jsx';
export { calculateUpgradeAnalysis } from '../src/seniority/components/UpgradeAnalyzer.jsx';
export { calculateAEAnalysis } from '../src/seniority/components/AEAnalysis.jsx';
