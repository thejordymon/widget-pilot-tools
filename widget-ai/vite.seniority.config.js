import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    ssr: 'server/seniorityAnalysisEntry.js',
    outDir: 'server-generated',
    emptyOutDir: true,
    copyPublicDir: false,
    rollupOptions: { output: { entryFileNames: 'seniorityAnalysis.js' } },
  },
});
