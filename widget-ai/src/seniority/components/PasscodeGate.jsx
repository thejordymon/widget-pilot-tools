import React, { useState, useEffect } from 'react';
import { Lock, ShieldCheck, AlertCircle } from 'lucide-react';

const SESSION_KEY = 'wpt_admin_unlocked';

const PasscodeGate = ({ onUnlock }) => {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [isShaking, setIsShaking] = useState(false);

  useEffect(() => {
    if (sessionStorage.getItem(SESSION_KEY) === 'true') {
      onUnlock();
    }
  }, [onUnlock]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const expected = import.meta.env.VITE_ADMIN_PASSCODE;

    if (!expected) {
      setError('Admin passcode is not configured.');
      return;
    }

    if (code === expected) {
      sessionStorage.setItem(SESSION_KEY, 'true');
      onUnlock();
    } else {
      setError('Incorrect passcode.');
      setCode('');
      setIsShaking(true);
      setTimeout(() => setIsShaking(false), 500);
    }
  };

  return (
    <div className="flex flex-col items-center justify-center p-8 bg-white rounded-xl shadow-lg border border-slate-200 max-w-sm mx-auto">
      <div className="bg-amber-50 p-4 rounded-full mb-4">
        <Lock size={40} className="text-amber-600" />
      </div>
      <h2 className="text-xl font-bold text-slate-800 mb-1">Admin Access Required</h2>
      <p className="text-slate-500 mb-6 text-center text-sm">
        Enter the admin passcode to access the database management tools.
      </p>

      <form onSubmit={handleSubmit} className={`w-full space-y-4 ${isShaking ? 'animate-shake' : ''}`}>
        <input
          type="password"
          placeholder="Enter passcode"
          value={code}
          onChange={(e) => { setCode(e.target.value); setError(''); }}
          className="w-full px-4 py-3 bg-slate-50 border border-slate-300 rounded-lg text-center text-lg tracking-widest focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
          autoFocus
        />
        {error && (
          <div className="flex items-center justify-center gap-1 text-red-600 text-sm">
            <AlertCircle size={14} />
            <span>{error}</span>
          </div>
        )}
        <button
          type="submit"
          disabled={!code}
          className={`w-full py-3 rounded-lg font-medium text-white shadow-md transition-all flex items-center justify-center gap-2 ${
            code
              ? 'bg-blue-600 hover:bg-blue-700 hover:shadow-lg'
              : 'bg-slate-300 cursor-not-allowed'
          }`}
        >
          <ShieldCheck size={18} />
          Unlock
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
