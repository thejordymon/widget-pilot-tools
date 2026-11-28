import React, { useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { verifyPasscodeWithServer } from '../services/adminAuth';

const PasscodeGate = ({ onUnlock }) => {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [isShaking, setIsShaking] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');
    try {
      const session = await verifyPasscodeWithServer(code);
      setCode('');
      onUnlock(session);
    } catch (err) {
      setError(err.message || 'Incorrect passcode.');
      setCode('');
      setIsShaking(true);
      setTimeout(() => setIsShaking(false), 500);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="w-full max-w-sm">
      <form onSubmit={handleSubmit} className={`flex w-full items-center gap-2 ${isShaking ? 'animate-shake' : ''}`}>
        <input
          type="password"
          aria-label="Passcode"
          autoComplete="current-password"
          maxLength={1024}
          value={code}
          onChange={(e) => { setCode(e.target.value); setError(''); }}
          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-4 py-3 text-lg tracking-widest outline-none transition-all focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
          autoFocus
          disabled={isLoading}
        />
        <button
          type="submit"
          disabled={!code || isLoading}
          className={`flex shrink-0 items-center justify-center gap-2 rounded-lg px-5 py-3 font-medium text-white transition-all ${
            code && !isLoading
              ? 'bg-blue-600 hover:bg-blue-700'
              : 'cursor-not-allowed bg-slate-300'
          }`}
        >
          {isLoading && <div aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-b-2 border-white" />}
          Enter
        </button>
      </form>
      {error && (
        <div role="alert" className="mt-2 flex items-center justify-center gap-1 text-sm text-red-600">
            <AlertCircle size={14} />
            <span>{error}</span>
        </div>
      )}

      <style>{`
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          20% { transform: translateX(-8px); }
          40% { transform: translateX(8px); }
          60% { transform: translateX(-6px); }
          80% { transform: translateX(6px); }
        }
        .animate-shake { animation: shake 0.4s ease-in-out; }
      `}</style>
    </div>
  );
};

export default PasscodeGate;
