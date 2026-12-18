import React from 'react';
import { formatGrams, formatRupees, getTodayStr } from '../utils/format';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function CalendarGrid({ month, dailyEntries = [], onSelectDate }) {
  const [year, mon] = month.split('-').map(Number);
  const firstDay = new Date(year, mon - 1, 1);
  const daysInMonth = new Date(year, mon, 0).getDate();
  const startOffset = (firstDay.getDay() + 6) % 7;

  const entryMap = {};
  for (const e of dailyEntries) {
    entryMap[e.date] = e;
  }

  const todayStr = getTodayStr();
  const cells = [];

  for (let i = 0; i < startOffset; i++) {
    cells.push(null);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${year}-${String(mon).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    cells.push({
      day: d,
      dateStr,
      entry: entryMap[dateStr] || null,
    });
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="grid grid-cols-7 bg-slate-50 border-b border-slate-200">
        {WEEKDAYS.map((w) => (
          <div
            key={w}
            className="py-2 text-center text-[11px] font-bold uppercase tracking-wider text-slate-500"
          >
            {w}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
        {cells.map((cell, idx) => {
          if (!cell) {
            return <div key={`empty-${idx}`} className="min-h-[76px] bg-slate-50/40" />;
          }

          const { day, dateStr, entry } = cell;
          const isToday = dateStr === todayStr;
          const hasCow = Number(entry?.cowLiters || 0) > 0;
          const hasBuf = Number(entry?.buffaloLiters || 0) > 0;
          const hasCowGhee = Number(entry?.cowGheeGrams || 0) > 0;
          const hasBufGhee = Number(entry?.buffaloGheeGrams || 0) > 0;
          const hasLegacyGhee = !hasCowGhee && !hasBufGhee && Number(entry?.gheeGrams || 0) > 0;
          const isEmpty = !entry || (!hasCow && !hasBuf && !hasCowGhee && !hasBufGhee && !hasLegacyGhee);

          return (
            <button
              key={dateStr}
              type="button"
              onClick={() => onSelectDate?.(dateStr, entry)}
              className={`min-h-[82px] p-1.5 flex flex-col justify-between text-left transition hover:bg-slate-50 relative ${
                isToday ? 'bg-dairy-50/50 ring-2 ring-inset ring-dairy-500' : ''
              } ${isEmpty ? 'bg-white' : 'bg-emerald-50/25'}`}
            >
              <div className="flex items-center justify-between w-full">
                <span
                  className={`text-xs font-bold ${
                    isToday
                      ? 'bg-dairy-600 text-white w-5 h-5 rounded-full inline-flex items-center justify-center'
                      : 'text-slate-700'
                  }`}
                >
                  {day}
                </span>
              </div>

              {isEmpty ? (
                <div className="mt-auto text-center py-1">
                  <span className="text-[10px] font-medium text-slate-300">—</span>
                </div>
              ) : (
                <div className="mt-1 space-y-0.5 w-full">
                  {hasCow && (
                    <div className="text-[10px] font-semibold px-1 py-0.5 rounded bg-emerald-100 text-emerald-800 truncate">
                      {entry.cowLiters}L Cow
                    </div>
                  )}
                  {hasBuf && (
                    <div className="text-[10px] font-semibold px-1 py-0.5 rounded bg-indigo-100 text-indigo-800 truncate">
                      {entry.buffaloLiters}L Buf
                    </div>
                  )}
                  {hasCowGhee && (
                    <div className="text-[10px] font-semibold px-1 py-0.5 rounded bg-amber-100 text-amber-800 truncate">
                      {formatGrams(entry.cowGheeGrams)} Cow Ghee
                    </div>
                  )}
                  {hasBufGhee && (
                    <div className="text-[10px] font-semibold px-1 py-0.5 rounded bg-orange-100 text-orange-800 truncate">
                      {formatGrams(entry.buffaloGheeGrams)} Buf Ghee
                    </div>
                  )}
                  {hasLegacyGhee && (
                    <div className="text-[10px] font-semibold px-1 py-0.5 rounded bg-amber-100 text-amber-800 truncate">
                      {formatGrams(entry.gheeGrams)} Ghee
                    </div>
                  )}
                  <div className="text-[10px] font-bold text-slate-600 text-right pt-0.5">
                    {formatRupees(entry.dayAmount)}
                  </div>
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
