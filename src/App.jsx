import React, { useEffect, useState } from 'react';
import { ArrowRight, KeyRound, Milk } from 'lucide-react';
import OwnerDashboard from './components/OwnerDashboard';

export default function App() {
  const [unlocked, setUnlocked] = useState(
    () => sessionStorage.getItem('milk_khata_unlocked') === '1'
  );
  const [info, setInfo] = useState(null);
  const [pin, setPin] = useState('1234');
  const [pinError, setPinError] = useState('');

  useEffect(() => {
    if (!unlocked) {
      fetch('/api/public/info')
        .then((r) => r.json())
        .then(setInfo)
        .catch(() => {});
    }
  }, [unlocked]);

  async function handleLogin(e) {
    e.preventDefault();
    setPinError('');
    try {
      const res = await fetch('/api/owner/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin }),
      });
      if (res.ok) {
        sessionStorage.setItem('milk_khata_unlocked', '1');
        setUnlocked(true);
      } else {
        setPinError('Incorrect PIN (default PIN is 1234)');
      }
    } catch {
      setPinError('Could not connect to server');
    }
  }

  function handleLogout() {
    sessionStorage.removeItem('milk_khata_unlocked');
    setUnlocked(false);
  }

  if (unlocked) {
    return <OwnerDashboard onLogout={handleLogout} />;
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-dairy-50 via-white to-slate-50 flex items-center justify-center p-4">
      <form
        onSubmit={handleLogin}
        className="max-w-sm w-full bg-white rounded-3xl border border-slate-200 shadow-sm p-6 space-y-5"
      >
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-dairy-600 text-white flex items-center justify-center mx-auto">
            <Milk className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            {info?.dairyName || 'My Milk Business'}
          </h1>
          <p className="text-xs text-slate-500">
            Daily Cow Milk, Buffalo Milk & Ghee Register
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1.5">
            PIN (Default: <span className="font-mono font-bold">1234</span>)
          </label>
          <div className="relative">
            <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="password"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-sm font-bold tracking-widest focus:outline-none focus:ring-2 focus:ring-dairy-500"
            />
          </div>
          {pinError && <p className="text-xs text-rose-600 mt-1.5 font-medium">{pinError}</p>}
        </div>

        <button
          type="submit"
          className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-dairy-600 hover:bg-dairy-700 text-white font-bold text-sm shadow-sm transition"
        >
          Open Milk Register
          <ArrowRight className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
