import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Milk,
  Plus,
  Sparkles,
  Wallet,
} from 'lucide-react';
import CalendarGrid from './CalendarGrid';
import EntryEditorModal from './EntryEditorModal';
import {
  formatGrams,
  formatPrettyDate,
  formatRupees,
  getCurrentMonthStr,
  getMonthLabel,
  getTodayStr,
  shiftMonthStr,
} from '../utils/format';

export default function CustomerCardView({ token, onBackToPortal, actor = 'customer' }) {
  const [month, setMonth] = useState(getCurrentMonthStr());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editorState, setEditorState] = useState({ open: false, date: getTodayStr(), entry: null });
  const [copiedUpi, setCopiedUpi] = useState(false);

  const loadCard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/card/${encodeURIComponent(token)}?month=${month}`);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Could not load Milk Card');
        setData(null);
      } else {
        setData(json);
      }
    } catch {
      setError('Failed to connect to server');
    } finally {
      setLoading(false);
    }
  }, [token, month]);

  useEffect(() => {
    loadCard();
  }, [loadCard]);

  const todayStr = getTodayStr();
  const todayEntry = data?.dailyEntries?.find((e) => e.date === todayStr) || null;

  function openDateEditor(dateStr, entry) {
    setEditorState({
      open: true,
      date: dateStr,
      entry: entry || null,
    });
  }

  function copyUpi() {
    if (!data?.dairy?.upiId) return;
    navigator.clipboard?.writeText(data.dairy.upiId);
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 2000);
  }

  if (loading && !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="text-center space-y-2">
          <div className="w-10 h-10 border-4 border-dairy-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-slate-600">Loading your Milk Card...</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="max-w-sm w-full bg-white rounded-2xl p-6 border border-slate-200 text-center space-y-4">
          <p className="text-rose-600 font-semibold">{error || 'Card not found'}</p>
          {onBackToPortal && (
            <button
              type="button"
              onClick={onBackToPortal}
              className="px-4 py-2 rounded-xl bg-dairy-600 text-white text-sm font-semibold"
            >
              Go Home
            </button>
          )}
        </div>
      </div>
    );
  }

  const { dairy, customer, rates, dailyEntries, payments } = data;

  return (
    <div className="min-h-screen bg-slate-50 pb-12">
      {/* Top Bar */}
      <header className="bg-dairy-700 text-white sticky top-0 z-30 shadow-md">
        <div className="max-w-3xl mx-auto px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {onBackToPortal && (
              <button
                type="button"
                onClick={onBackToPortal}
                title="Back"
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div className="min-w-0">
              <p className="text-[11px] uppercase tracking-wider text-dairy-100 font-semibold truncate">
                {dairy.dairyName} • My Milk Card
              </p>
              <h1 className="text-lg font-bold truncate">{customer.name}</h1>
            </div>
          </div>

          <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-white/15 shrink-0 capitalize">
            {customer.primaryProduct === 'ghee'
              ? 'Ghee Customer'
              : `${customer.primaryProduct} Milk`}
          </span>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-5 space-y-5">
        {/* Month Switcher + Quick Log Today CTA */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex items-center justify-between sm:justify-start gap-2 bg-white border border-slate-200 rounded-xl p-1 shadow-xs">
            <button
              type="button"
              onClick={() => setMonth((m) => shiftMonthStr(m, -1))}
              className="p-2 rounded-lg hover:bg-slate-100 text-slate-700"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-1.5 px-2 font-bold text-sm text-slate-800">
              <Calendar className="w-4 h-4 text-dairy-600" />
              {getMonthLabel(month)}
            </div>
            <button
              type="button"
              onClick={() => setMonth((m) => shiftMonthStr(m, 1))}
              className="p-2 rounded-lg hover:bg-slate-100 text-slate-700"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => openDateEditor(todayStr, todayEntry)}
            className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-dairy-600 hover:bg-dairy-700 text-white font-bold text-sm shadow-md transition"
          >
            <Plus className="w-4 h-4" />
            {todayEntry ? "Update Today's Entry" : "Log Today's Milk / Ghee"}
          </button>
        </div>

        {/* Today's Quick Status Card */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <div>
            <p className="text-xs font-semibold text-slate-500">
              Today ({formatPrettyDate(todayStr)})
            </p>
            {todayEntry ? (
              <div className="flex flex-wrap items-center gap-2 mt-1">
                {todayEntry.cowLiters > 0 && (
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-xs font-bold">
                    {todayEntry.cowLiters} L Cow Milk
                  </span>
                )}
                {todayEntry.buffaloLiters > 0 && (
                  <span className="px-2.5 py-1 rounded-lg bg-indigo-100 text-indigo-800 text-xs font-bold">
                    {todayEntry.buffaloLiters} L Buffalo Milk
                  </span>
                )}
                {todayEntry.gheeGrams > 0 && (
                  <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-800 text-xs font-bold">
                    {formatGrams(todayEntry.gheeGrams)} Ghee
                  </span>
                )}
                <span className="text-xs font-semibold text-slate-500">
                  • {formatRupees(todayEntry.dayAmount)}
                </span>
              </div>
            ) : (
              <p className="text-sm font-medium text-slate-600 mt-0.5">
                Nothing logged yet for today (<span className="font-bold">₹0</span> counted). Tap above only if you bought today.
              </p>
            )}
          </div>

          {todayEntry && (
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                todayEntry.status === 'confirmed'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border border-amber-200'
              }`}
            >
              {todayEntry.status === 'confirmed' ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" /> Confirmed
                </>
              ) : (
                <>
                  <Clock className="w-3.5 h-3.5" /> Pending Dairy Check
                </>
              )}
            </span>
          )}
        </div>

        {/* Monthly Totals Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <Milk className="w-3.5 h-3.5" /> Cow Milk
            </div>
            <p className="text-lg font-extrabold text-slate-900 mt-1">
              {data.cowLiters} L
            </p>
            <p className="text-xs text-slate-500">
              {formatRupees(data.cowAmount)} (@ ₹{rates.cow}/L)
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-700">
              <Milk className="w-3.5 h-3.5" /> Buffalo Milk
            </div>
            <p className="text-lg font-extrabold text-slate-900 mt-1">
              {data.buffaloLiters} L
            </p>
            <p className="text-xs text-slate-500">
              {formatRupees(data.buffaloAmount)} (@ ₹{rates.buffalo}/L)
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700">
              <Sparkles className="w-3.5 h-3.5" /> Desi Ghee
            </div>
            <p className="text-lg font-extrabold text-slate-900 mt-1">
              {formatGrams(data.gheeGrams)}
            </p>
            <p className="text-xs text-slate-500">
              {formatRupees(data.gheeAmount)} (@ ₹{rates.ghee}/kg)
            </p>
          </div>

          <div className="bg-dairy-700 text-white rounded-2xl p-3.5 shadow-sm">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-dairy-100">
              <Wallet className="w-3.5 h-3.5" /> Balance Due
            </div>
            <p className="text-xl font-extrabold mt-1">
              {formatRupees(data.balanceDue)}
            </p>
            <p className="text-xs text-dairy-100">
              Bill {formatRupees(data.totalBill)} • Paid {formatRupees(data.totalPaid)}
            </p>
          </div>
        </div>

        {/* Rule reminder + Legend */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 px-1">
          <p>
            Tap any date to add/edit. <span className="font-semibold">Empty dates (—) = ₹0 counted.</span>
          </p>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-amber-500" /> Customer Logged
            </span>
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Confirmed
            </span>
          </div>
        </div>

        {/* Calendar Grid */}
        <CalendarGrid
          month={month}
          dailyEntries={dailyEntries}
          onSelectDate={openDateEditor}
        />

        {/* Payments & UPI Box */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
            <h3 className="text-sm font-bold text-slate-900">Payments This Month</h3>
            {payments.length === 0 ? (
              <p className="text-xs text-slate-500">No payments recorded yet for {getMonthLabel(month)}.</p>
            ) : (
              <div className="space-y-2">
                {payments.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between text-xs bg-slate-50 rounded-lg px-3 py-2"
                  >
                    <div>
                      <p className="font-semibold text-slate-800">{p.method}</p>
                      <p className="text-slate-500">{p.date}{p.note ? ` • ${p.note}` : ''}</p>
                    </div>
                    <span className="font-bold text-emerald-700">{formatRupees(p.amount)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900">Pay Dairy Directly</h3>
            <p className="text-xs text-slate-600">
              Pay your monthly total or advance using UPI:
            </p>
            <div className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
              <span className="text-xs font-mono font-semibold text-slate-800 truncate">
                {dairy.upiId || 'Not set'}
              </span>
              {dairy.upiId && (
                <button
                  type="button"
                  onClick={copyUpi}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copiedUpi ? 'Copied!' : 'Copy'}
                </button>
              )}
            </div>
            {dairy.ownerPhone && (
              <p className="text-xs text-slate-500">
                Dairy Contact: <span className="font-semibold">{dairy.ownerPhone}</span>
              </p>
            )}
          </div>
        </div>
      </main>

      <EntryEditorModal
        isOpen={editorState.open}
        onClose={() => setEditorState((s) => ({ ...s, open: false }))}
        date={editorState.date}
        customer={customer}
        rates={rates}
        entry={editorState.entry}
        actor={actor}
        onSaved={loadCard}
      />
    </div>
  );
}
