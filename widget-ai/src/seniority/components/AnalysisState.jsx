import React from 'react';

export default function AnalysisState({ state }) {
  return (
    <div role={state.error ? 'alert' : 'status'} className="rounded-xl border border-slate-200 bg-white p-8 text-slate-600">
      {state.error ? (
        <>
          <p>{state.error} No backup or sample data is being used.</p>
          <button type="button" onClick={state.retry} className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-white">
            Retry live analysis
          </button>
        </>
      ) : <p>Preparing your analysis…</p>}
    </div>
  );
}
