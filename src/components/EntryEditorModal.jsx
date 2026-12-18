import React, { useEffect, useState } from 'react';
import { Check, Milk, Sparkles, Trash2, X } from 'lucide-react';
import { resolveEntryQuantities, saveEntryToCloud } from '../services/dairyApi';
import { formatGrams, formatPrettyDate, formatRupees, round2 } from '../utils/format';

const MILK_CHIPS = [0.5, 1, 1.5, 2, 2.5, 3];
const GHEE_CHIPS = [250, 500, 1000];

export default function EntryEditorModal({
  isOpen,
  onClose,
  userId,
  date,
  customer,
  rates,
  entry,
  onSaved,
}) {
  const [milkType, setMilkType] = useState('cow');
  const [cowLiters, setCowLiters] = useState(0);
  const [buffaloLiters, setBuffaloLiters] = useState(0);
  const [gheeType, setGheeType] = useState('cow');
  const [cowGheeGrams, setCowGheeGrams] = useState(0);
  const [buffaloGheeGrams, setBuffaloGheeGrams] = useState(0);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const {
      cowLiters: c,
      buffaloLiters: b,
      cowGheeGrams: cg,
      buffaloGheeGrams: bg,
    } = resolveEntryQuantities(entry, customer);

    setCowLiters(c);
    setBuffaloLiters(b);
    setCowGheeGrams(cg);
    setBuffaloGheeGrams(bg);
    setNote(entry?.note || '');
    setError('');

    if (b > 0 && c === 0) {
      setMilkType('buffalo');
    } else if (c > 0) {
      setMilkType('cow');
    } else {
      setMilkType(
        customer?.primaryProduct === 'buffalo' || customer?.primaryProduct === 'buffaloGhee'
          ? 'buffalo'
          : 'cow'
      );
    }

    if (bg > 0 && cg === 0) {
      setGheeType('buffalo');
    } else if (cg > 0) {
      setGheeType('cow');
    } else {
      setGheeType(
        customer?.primaryProduct === 'buffalo' || customer?.primaryProduct === 'buffaloGhee'
          ? 'buffalo'
          : 'cow'
      );
    }
  }, [isOpen, entry, customer]);

  if (!isOpen || !customer) return null;

  const activeMilkQty = milkType === 'cow' ? cowLiters : buffaloLiters;
  const setActiveMilkQty = (val) => {
    const num = Math.max(0, Number(val || 0));
    if (milkType === 'cow') {
      setCowLiters(num);
    } else {
      setBuffaloLiters(num);
    }
  };

  const activeGheeGrams = gheeType === 'cow' ? cowGheeGrams : buffaloGheeGrams;
  const setActiveGheeGrams = (val) => {
    const num = Math.max(0, Math.round(Number(val || 0)));
    if (gheeType === 'cow') {
      setCowGheeGrams(num);
    } else {
      setBuffaloGheeGrams(num);
    }
  };

  const dayTotal = round2(
    Number(cowLiters || 0) * Number(rates?.cow || 0) +
      Number(buffaloLiters || 0) * Number(rates?.buffalo || 0) +
      (Number(cowGheeGrams || 0) / 1000) * Number(rates?.cowGhee || 0) +
      (Number(buffaloGheeGrams || 0) / 1000) * Number(rates?.buffaloGhee || 0)
  );

  async function submitEntry(cVal, bVal, cgVal, bgVal) {
    setSaving(true);
    setError('');
    try {
      await saveEntryToCloud(userId, {
        customerId: customer.id,
        date,
        cowLiters: Number(cVal || 0),
        buffaloLiters: Number(bVal || 0),
        cowGheeGrams: Number(cgVal || 0),
        buffaloGheeGrams: Number(bgVal || 0),
        note,
      });
      onSaved?.();
      onClose();
    } catch (err) {
      setError(err?.message || 'Could not save entry to Firestore');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 p-0 sm:p-4 animate-backdrop">
      <div className="w-full max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col animate-modal">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-dairy-600">
              {customer.name}
            </p>
            <h3 className="text-lg font-bold text-slate-900">
              {formatPrettyDate(date)}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5 overflow-y-auto">
          {/* Section 1: MILK */}
          <div className="rounded-xl border border-dairy-200 bg-dairy-50/40 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-dairy-100 text-dairy-700">
                  <Milk className="w-4 h-4" />
                </span>
                <div>
                  <h4 className="font-bold text-slate-900 text-sm">Milk</h4>
                  <p className="text-xs text-slate-500">
                    Cow ₹{rates?.cow}/L • Buffalo ₹{rates?.buffalo}/L
                  </p>
                </div>
              </div>
              <span className="text-xs font-semibold text-dairy-700">
                {cowLiters > 0 && `${cowLiters}L Cow `}
                {buffaloLiters > 0 && `${buffaloLiters}L Buffalo`}
                {cowLiters === 0 && buffaloLiters === 0 && '0 L'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMilkType('cow')}
                className={`py-2 px-3 rounded-lg text-sm font-semibold border transition ${
                  milkType === 'cow'
                    ? 'bg-dairy-600 text-white border-dairy-600 shadow-sm'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-dairy-300'
                }`}
              >
                Cow Milk {cowLiters > 0 ? `(${cowLiters}L)` : ''}
              </button>
              <button
                type="button"
                onClick={() => setMilkType('buffalo')}
                className={`py-2 px-3 rounded-lg text-sm font-semibold border transition ${
                  milkType === 'buffalo'
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                }`}
              >
                Buffalo Milk {buffaloLiters > 0 ? `(${buffaloLiters}L)` : ''}
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setActiveMilkQty(0)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                  activeMilkQty === 0
                    ? 'bg-slate-800 text-white border-slate-800'
                    : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                0 L
              </button>
              {MILK_CHIPS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setActiveMilkQty(q)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                    Number(activeMilkQty) === q
                      ? 'bg-dairy-600 text-white border-dairy-600'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-dairy-400'
                  }`}
                >
                  {q} L
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-slate-600 shrink-0">
                Custom ({milkType === 'cow' ? 'Cow' : 'Buffalo'} L):
              </label>
              <input
                type="number"
                step="0.25"
                min="0"
                placeholder="0"
                value={activeMilkQty === 0 ? '' : activeMilkQty}
                onChange={(e) => setActiveMilkQty(e.target.value === '' ? 0 : e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-dairy-500"
              />
            </div>
          </div>

          {/* Section 2: GHEE */}
          <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-amber-100 text-amber-700">
                  <Sparkles className="w-4 h-4" />
                </span>
                <div>
                  <h4 className="font-bold text-slate-900 text-sm">Ghee</h4>
                  <p className="text-xs text-slate-500">
                    Cow ₹{rates?.cowGhee}/kg • Buffalo ₹{rates?.buffaloGhee}/kg
                  </p>
                </div>
              </div>
              <span className="text-xs font-semibold text-amber-800 text-right">
                {cowGheeGrams > 0 && `${formatGrams(cowGheeGrams)} Cow `}
                {buffaloGheeGrams > 0 && `${formatGrams(buffaloGheeGrams)} Buffalo`}
                {cowGheeGrams === 0 && buffaloGheeGrams === 0 && '0g'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setGheeType('cow')}
                className={`py-2 px-3 rounded-lg text-sm font-semibold border transition ${
                  gheeType === 'cow'
                    ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-amber-300'
                }`}
              >
                Cow Ghee {cowGheeGrams > 0 ? `(${formatGrams(cowGheeGrams)})` : ''}
              </button>
              <button
                type="button"
                onClick={() => setGheeType('buffalo')}
                className={`py-2 px-3 rounded-lg text-sm font-semibold border transition ${
                  gheeType === 'buffalo'
                    ? 'bg-orange-600 text-white border-orange-600 shadow-sm'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-orange-300'
                }`}
              >
                Buffalo Ghee {buffaloGheeGrams > 0 ? `(${formatGrams(buffaloGheeGrams)})` : ''}
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setActiveGheeGrams(0)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                  Number(activeGheeGrams) === 0
                    ? 'bg-slate-800 text-white border-slate-800'
                    : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                0g
              </button>
              {GHEE_CHIPS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setActiveGheeGrams(g)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                    Number(activeGheeGrams) === g
                      ? gheeType === 'cow'
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-orange-600 text-white border-orange-600'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-amber-400'
                  }`}
                >
                  {formatGrams(g)}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-slate-600 shrink-0">
                Custom ({gheeType === 'cow' ? 'Cow' : 'Buffalo'} Ghee g):
              </label>
              <input
                type="number"
                step="50"
                min="0"
                placeholder="0"
                value={activeGheeGrams === 0 ? '' : activeGheeGrams}
                onChange={(e) =>
                  setActiveGheeGrams(
                    e.target.value === '' ? 0 : Math.max(0, Number(e.target.value || 0))
                  )
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
          </div>

          {/* Note */}
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Note (optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Extra 1L, 500g ghee jar"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-dairy-500"
            />
          </div>

          {error && (
            <p className="text-sm text-rose-600 font-medium bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
              {error}
            </p>
          )}
        </div>

        <div className="px-5 py-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-slate-500">Day Total</p>
            <p className="text-lg font-extrabold text-slate-900">
              {formatRupees(dayTotal)}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {entry && (
              <button
                type="button"
                disabled={saving}
                onClick={() => submitEntry(0, 0, 0, 0)}
                title="Clear day to 0"
                className="p-2.5 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={() => submitEntry(cowLiters, buffaloLiters, cowGheeGrams, buffaloGheeGrams)}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-dairy-600 hover:bg-dairy-700 text-white font-semibold text-sm shadow-sm disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              {saving ? 'Saving...' : dayTotal === 0 ? 'Keep Empty (₹0)' : 'Save Entry'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
