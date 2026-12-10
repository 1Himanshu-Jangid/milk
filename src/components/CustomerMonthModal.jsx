import React, { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import CalendarGrid from './CalendarGrid';
import EntryEditorModal from './EntryEditorModal';
import {
  formatGrams,
  formatRupees,
  getMonthLabel,
  shiftMonthStr,
} from '../utils/format';

export default function CustomerMonthModal({
  isOpen,
  onClose,
  customerId,
  initialMonth,
  onChanged,
}) {
  const [month, setMonth] = useState(initialMonth);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  const [editor, setEditor] = useState({ open: false, date: '', entry: null });

  useEffect(() => {
    if (isOpen) setMonth(initialMonth);
  }, [isOpen, initialMonth]);

  const loadMonth = useCallback(async () => {
    if (!isOpen || !customerId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/owner/customers/${customerId}/month?month=${month}`);
      if (res.ok) {
        setSummary(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, [isOpen, customerId, month]);

  useEffect(() => {
    loadMonth();
  }, [loadMonth]);

  if (!isOpen || !customerId) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-slate-900/50 p-0 sm:p-4">
      <div className="w-full max-w-2xl bg-slate-50 rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="bg-white px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-dairy-600 uppercase">Monthly Register</p>
            <h3 className="text-lg font-bold text-slate-900">
              {summary?.customer?.name || 'Loading...'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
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
                  Total: {formatRupees(summary.totalBill)} • Paid: {formatRupees(summary.totalPaid)}
                </p>
                <p className="text-base font-extrabold text-slate-900">
                  Due: {formatRupees(summary.balanceDue)}
                </p>
              </div>
            )}
          </div>

          {summary && (
            <div className="grid grid-cols-3 gap-2 text-xs">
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
                <p className="text-amber-700 font-semibold">Ghee</p>
                <p className="font-extrabold text-slate-900 text-sm mt-0.5">
                  {formatGrams(summary.gheeGrams)}
                </p>
                <p className="text-slate-500">{formatRupees(summary.gheeAmount)}</p>
              </div>
            </div>
          )}

          <p className="text-xs text-slate-500">
            Tap any date to add or edit Milk & Ghee. Empty dates (—) count ₹0.
          </p>

          {loading && !summary ? (
            <p className="text-center text-sm text-slate-500 py-8">Loading calendar...</p>
          ) : (
            <CalendarGrid
              month={month}
              dailyEntries={summary?.dailyEntries || []}
              onSelectDate={(dateStr, entry) =>
                setEditor({ open: true, date: dateStr, entry: entry || null })
              }
            />
          )}
        </div>
      </div>

      <EntryEditorModal
        isOpen={editor.open}
        onClose={() => setEditor({ open: false, date: '', entry: null })}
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
