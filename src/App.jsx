import React, { useEffect, useState } from 'react';
import { ArrowRight, KeyRound, Milk, Search, ShieldCheck, Sparkles, UserCheck } from 'lucide-react';
import CustomerCardView from './components/CustomerCardView';
import OwnerDashboard from './components/OwnerDashboard';

export default function App() {
  const [view, setView] = useState('portal'); // 'portal' | 'owner' | 'customer'
  const [cardToken, setCardToken] = useState('');
  const [cardActor, setCardActor] = useState('customer');
  const [info, setInfo] = useState(null);
  const [pin, setPin] = useState('1234');
  const [pinError, setPinError] = useState('');
  const [custSearch, setCustSearch] = useState('');

  // Check URL ?card=token on initial load
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('card');
    if (token) {
      setCardToken(token);
      setCardActor('customer');
      setView('customer');
    }
  }, []);

  useEffect(() => {
    if (view === 'portal') {
      fetch('/api/public/info')
        .then((r) => r.json())
        .then(setInfo)
        .catch(() => {});
    }
  }, [view]);

  function openCustomerCard(token, actor = 'customer') {
    setCardToken(token);
    setCardActor(actor);
    setView('customer');
    const url = new URL(window.location.href);
    url.searchParams.set('card', token);
    window.history.replaceState({}, '', url);
  }

  function backToPortal() {
    setView('portal');
    const url = new URL(window.location.href);
    url.searchParams.delete('card');
    window.history.replaceState({}, '', url);
  }

  async function handleOwnerLogin(e) {
    e.preventDefault();
    setPinError('');
    try {
      const res = await fetch('/api/owner/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin }),
      });
      if (res.ok) {
        setView('owner');
      } else {
        setPinError('Incorrect PIN (default demo PIN is 1234)');
      }
    } catch {
      setPinError('Could not connect to server');
    }
  }

  if (view === 'owner') {
    return (
      <OwnerDashboard
        onExit={backToPortal}
        onOpenCustomerCard={(token, actor) => openCustomerCard(token, actor)}
      />
    );
  }

  if (view === 'customer' && cardToken) {
    return (
      <CustomerCardView
        token={cardToken}
        actor={cardActor}
        onBackToPortal={() => {
          if (cardActor === 'owner') {
            setView('owner');
          } else {
            backToPortal();
          }
        }}
      />
    );
  }

  const samples = info?.sampleCustomers || [];
  const filteredSamples = samples.filter((c) =>
    c.name.toLowerCase().includes(custSearch.trim().toLowerCase())
  );

  return (
    <div className="min-h-screen bg-gradient-to-b from-dairy-50 via-white to-slate-50">
      <div className="max-w-4xl mx-auto px-4 py-8 sm:py-12 space-y-8">
        {/* Hero */}
        <div className="text-center space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-dairy-100 text-dairy-800 text-xs font-bold">
            <Milk className="w-3.5 h-3.5" />
            Digital Milk & Ghee Attendance
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            {info?.dairyName || 'Milk Khata'}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 max-w-xl mx-auto">
            Every date starts empty (<strong>₹0</strong>). Customers log Milk & Ghee only on days they buy, both sides view the same live calendar, and monthly WhatsApp bills are calculated in seconds.
          </p>
          {info?.rates && (
            <div className="inline-flex flex-wrap justify-center gap-2 pt-1">
              <span className="px-3 py-1 rounded-full bg-white border border-slate-200 text-xs font-bold text-emerald-700">
                Cow Milk: ₹{info.rates.cow}/L
              </span>
              <span className="px-3 py-1 rounded-full bg-white border border-slate-200 text-xs font-bold text-indigo-700">
                Buffalo Milk: ₹{info.rates.buffalo}/L
              </span>
              <span className="px-3 py-1 rounded-full bg-white border border-slate-200 text-xs font-bold text-amber-700">
                Ghee: ₹{info.rates.ghee}/kg
              </span>
            </div>
          )}
        </div>

        {/* Two Entry Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
          {/* Owner Card */}
          <form
            onSubmit={handleOwnerLogin}
            className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 space-y-4"
          >
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-2xl bg-slate-900 text-white">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">Dairy Owner Login</h2>
                <p className="text-xs text-slate-500">
                  Manage {info?.customerCount ?? 28} customers, confirm entries & send WhatsApp bills
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Owner PIN (Demo PIN: <span className="font-mono font-bold">1234</span>)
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
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm shadow-sm transition"
            >
              Open Owner Dashboard
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Customer Quick Preview */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-2xl bg-dairy-600 text-white">
                <UserCheck className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">Customer "My Milk Card"</h2>
                <p className="text-xs text-slate-500">
                  Pick any customer below to preview their private Milk Card link
                </p>
              </div>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search customer name..."
                value={custSearch}
                onChange={(e) => setCustSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-dairy-500"
              />
            </div>

            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 border border-slate-100 rounded-2xl">
              {filteredSamples.length === 0 ? (
                <p className="p-4 text-xs text-slate-500 text-center">
                  No customers yet. Add customers in the Owner Dashboard!
                </p>
              ) : (
                filteredSamples.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => openCustomerCard(c.token, 'customer')}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-dairy-50/70 transition text-left"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          c.primaryProduct === 'cow'
                            ? 'bg-emerald-500'
                            : c.primaryProduct === 'buffalo'
                            ? 'bg-indigo-500'
                            : 'bg-amber-500'
                        }`}
                      />
                      <span className="text-sm font-semibold text-slate-800 truncate">
                        {c.name}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-dairy-700 shrink-0">
                      {c.primaryProduct === 'ghee' ? (
                        <Sparkles className="w-3 h-3 text-amber-600" />
                      ) : null}
                      Open Card →
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
