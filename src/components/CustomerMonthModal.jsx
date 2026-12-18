import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  List,
  MessageCircle,
  X,
} from 'lucide-react';
import { loadCustomerMonthFromCloud } from '../services/dairyApi';
import CalendarGrid from './CalendarGrid';
import EntryEditorModal from './EntryEditorModal';
import {
  buildWhatsAppBillText,
  buildWhatsAppUrl,
  formatGrams,
  formatRupees,
  getMonthDates,
  getMonthLabel,
  shiftMonthStr,
} from '../utils/format';

export default function CustomerMonthModal({
  isOpen,
  onClose,
  user,
  customerId,
  initialMonth,
  dairyName,
  upiId,
  onChanged,
}) {
  const [month, setMonth] = useState(initialMonth);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [viewMode, setViewMode] = useState('list');
  const [onlyBought, setOnlyBought] = useState(false);
  const [editor, setEditor] = useState({ open: false, date: '', entry: null });

  useEffect(() => {
    if (isOpen) {
      setMonth(initialMonth);
      setSummary(null);
      setLoadError('');
    }
  }, [isOpen, initialMonth, customerId]);

  const loadMonth = useCallback(async () => {
    if (!isOpen || !customerId || !user) return;
    setLoading(true);
    setLoadError('');
    try {
      const data = await loadCustomerMonthFromCloud(user, customerId, month);
      setSummary(data);
    } catch (err) {
      setLoadError(err?.message || 'Could not load monthly records');
    } finally {
      setLoading(false);
    }
  }, [isOpen, user, customerId, month]);

  useEffect(() => {
    loadMonth();
  }, [loadMonth]);

  const rows = useMemo(() => {
    const allDays = getMonthDates(month);
    const map = {};
    for (const e of summary?.dailyEntries || []) {
      map[e.date] = e;
    }
    const combined = allDays.map((d) => ({
      ...d,
      entry: map[d.dateStr] || null,
    }));
    if (onlyBought) {
      return combined.filter((r) => Boolean(r.entry));
    }
    return combined;
  }, [month, summary, onlyBought]);

  if (!isOpen || !customerId) return null;

  function handleSendWhatsApp() {
    if (!summary) return;
    const text = buildWhatsAppBillText({
      dairyName: dairyName || 'My Milk Business',
      upiId,
      summary,
      includeDaily: true,
    });
    window.open(buildWhatsAppUrl(summary.customer.phone, text), '_blank');
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-slate-900/45 p-0 sm:p-4 animate-backdrop">
      <div className="w-full max-w-2xl bg-slate-50 rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[92vh] flex flex-col overflow-hidden animate-modal">
        <div className="bg-white px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-dairy-600 uppercase">
              Day-by-Day Cross-Check
            </p>
            <h3 className="text-lg font-bold text-slate-900">
              {summary?.customer?.name || 'Loading...'}
            </h3>
          </div>
          <div className="flex items-center gap-2">
            {summary && (
              <button
                type="button"
                onClick={handleSendWhatsApp}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-bold"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                Send WhatsApp Bill
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 bg-white border border-slate-200 rounded-xl p-1">
              <button
                type="button"
                onClick={() => setMonth((m) => shiftMonthStr(m, -1))}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2 text-sm font-bold text-slate-800">
                {getMonthLabel(month)}
              </span>
              <button
                type="button"
                onClick={() => setMonth((m) => shiftMonthStr(m, 1))}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {summary && (
              <div className="text-right">
                <p className="text-xs text-slate-500">
                  {summary.activeDays} days bought • Bill {formatRupees(summary.totalBill)} • Paid{' '}
                  {formatRupees(summary.totalPaid)}
                </p>
                <p className="text-base font-extrabold text-slate-900">
                  Balance Due: {formatRupees(summary.balanceDue)}
                </p>
              </div>
            )}
          </div>

          {summary && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="bg-white rounded-xl border border-slate-200 p-3">
                <p className="text-emerald-700 font-semibold">Cow Milk</p>
                <p className="font-extrabold text-slate-900 text-sm mt-0.5">
                  {summary.cowLiters} L
                </p>
                <p className="text-slate-500">{formatRupees(summary.cowAmount)}</p>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-3">
                <p className="text-indigo-700 font-semibold">Buffalo Milk</p>
                <p className="font-extrabold text-slate-900 text-sm mt-0.5">
                  {summary.buffaloLiters} L
                </p>
                <p className="text-slate-500">{formatRupees(summary.buffaloAmount)}</p>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-3">
                <p className="text-amber-700 font-semibold">Cow Ghee</p>
                <p className="font-extrabold text-slate-900 text-sm mt-0.5">
                  {formatGrams(summary.cowGheeGrams)}
                </p>
                <p className="text-slate-500">{formatRupees(summary.cowGheeAmount)}</p>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-3">
                <p className="text-orange-700 font-semibold">Buffalo Ghee</p>
                <p className="font-extrabold text-slate-900 text-sm mt-0.5">
                  {formatGrams(summary.buffaloGheeGrams)}
                </p>
                <p className="text-slate-500">{formatRupees(summary.buffaloGheeAmount)}</p>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg ${
                  viewMode === 'list' ? 'bg-slate-900 text-white' : 'text-slate-600'
                }`}
              >
                <List className="w-3.5 h-3.5" /> Day-by-Day Table
              </button>
              <button
                type="button"
                onClick={() => setViewMode('calendar')}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg ${
                  viewMode === 'calendar' ? 'bg-slate-900 text-white' : 'text-slate-600'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" /> Calendar
              </button>
            </div>

            {viewMode === 'list' && (
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyBought}
                  onChange={(e) => setOnlyBought(e.target.checked)}
                  className="rounded border-slate-300 text-dairy-600 focus:ring-dairy-500"
                />
                Show bought days only
              </label>
            )}
          </div>

          {loadError ? (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-xs text-rose-800">
              {loadError}
            </div>
          ) : loading && !summary ? (
            <p className="text-center text-sm text-slate-500 py-8">Loading records...</p>
          ) : viewMode === 'calendar' ? (
            <CalendarGrid
              month={month}
              dailyEntries={summary?.dailyEntries || []}
              onSelectDate={(dateStr, entry) =>
                setEditor({ open: true, date: dateStr, entry: entry || null })
              }
            />
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                    <tr>
                      <th className="py-2.5 px-3 font-bold">Date</th>
                      <th className="py-2.5 px-3 font-bold">Cow Milk</th>
                      <th className="py-2.5 px-3 font-bold">Buf Milk</th>
                      <th className="py-2.5 px-3 font-bold">Cow Ghee</th>
                      <th className="py-2.5 px-3 font-bold">Buf Ghee</th>
                      <th className="py-2.5 px-3 font-bold text-right">Amount</th>
                      <th className="py-2.5 px-3 font-bold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-6 text-center text-slate-400">
                          No purchases recorded in this month (₹0)
                        </td>
                      </tr>
                    ) : (
                      rows.map((r) => {
                        const e = r.entry;
                        return (
                          <tr
                            key={r.dateStr}
                            className={e ? 'bg-emerald-50/20' : 'text-slate-400'}
                          >
                            <td className="py-2 px-3 font-semibold text-slate-800 whitespace-nowrap">
                              {r.label}{' '}
                              <span className="text-[11px] font-normal text-slate-400">
                                ({r.weekday})
                              </span>
                            </td>
                            <td className="py-2 px-3 font-semibold text-emerald-700">
                              {e?.cowLiters > 0 ? `${e.cowLiters} L` : '—'}
                            </td>
                            <td className="py-2 px-3 font-semibold text-indigo-700">
                              {e?.buffaloLiters > 0 ? `${e.buffaloLiters} L` : '—'}
                            </td>
                            <td className="py-2 px-3 font-semibold text-amber-700">
                              {e?.cowGheeGrams > 0 ? formatGrams(e.cowGheeGrams) : '—'}
                            </td>
                            <td className="py-2 px-3 font-semibold text-orange-700">
                              {e?.buffaloGheeGrams > 0 ? formatGrams(e.buffaloGheeGrams) : '—'}
                            </td>
                            <td className="py-2 px-3 font-bold text-right text-slate-900">
                              {e ? formatRupees(e.dayAmount) : '₹0'}
                            </td>
                            <td className="py-2 px-3 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  setEditor({ open: true, date: r.dateStr, entry: e || null })
                                }
                                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                              >
                                {e ? 'Edit' : '+ Add'}
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                  {summary && (
                    <tfoot className="bg-slate-900 text-white font-bold">
                      <tr>
                        <td className="py-2.5 px-3">Total</td>
                        <td className="py-2.5 px-3">{summary.cowLiters} L</td>
                        <td className="py-2.5 px-3">{summary.buffaloLiters} L</td>
                        <td className="py-2.5 px-3">{formatGrams(summary.cowGheeGrams)}</td>
                        <td className="py-2.5 px-3">{formatGrams(summary.buffaloGheeGrams)}</td>
                        <td className="py-2.5 px-3 text-right">
                          {formatRupees(summary.totalBill)}
                        </td>
                        <td className="py-2.5 px-3" />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      <EntryEditorModal
        isOpen={editor.open}
        onClose={() => setEditor({ open: false, date: '', entry: null })}
        userId={user?.uid}
        date={editor.date}
        customer={summary?.customer}
        rates={summary?.rates}
        entry={editor.entry}
        onSaved={() => {
          loadMonth();
          onChanged?.();
        }}
      />
    </div>
  );
}
