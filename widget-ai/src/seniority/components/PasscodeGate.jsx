import React, { useState } from 'react';
import { Lock, ShieldCheck, AlertCircle } from 'lucide-react';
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
    <div className="flex flex-col items-center justify-center p-8 bg-white rounded-xl shadow-lg border border-slate-200 max-w-sm mx-auto">
      <div className="bg-amber-50 p-4 rounded-full mb-4">
        <Lock size={40} className="text-amber-600" />
      </div>
      <h2 className="text-xl font-bold text-slate-800 mb-1">Admin Access</h2>
      <p className="text-slate-500 mb-6 text-center text-sm">
        Enter the existing database-upload passcode to unlock the tools.
      </p>
      <p className="mb-4 text-center text-xs text-slate-500">This also grants database upload access.</p>

      <form onSubmit={handleSubmit} className={`w-full space-y-4 ${isShaking ? 'animate-shake' : ''}`}>
        <input
          type="password"
          aria-label="Admin passcode"
          autoComplete="current-password"
          maxLength={1024}
          placeholder="Enter passcode"
          value={code}
          onChange={(e) => { setCode(e.target.value); setError(''); }}
          className="w-full px-4 py-3 bg-slate-50 border border-slate-300 rounded-lg text-center text-lg tracking-widest focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
          autoFocus
          disabled={isLoading}
        />
        {error && (
          <div className="flex items-center justify-center gap-1 text-red-600 text-sm">
            <AlertCircle size={14} />
            <span>{error}</span>
          </div>
        )}
        <button
          type="submit"
          disabled={!code || isLoading}
          className={`w-full py-3 rounded-lg font-medium text-white shadow-md transition-all flex items-center justify-center gap-2 ${
            code && !isLoading
              ? 'bg-blue-600 hover:bg-blue-700 hover:shadow-lg'
              : 'bg-slate-300 cursor-not-allowed'
          }`}
        >
          {isLoading
            ? <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white" />
            : <><ShieldCheck size={18} />Unlock</>
          }
        </button>
      </form>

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
