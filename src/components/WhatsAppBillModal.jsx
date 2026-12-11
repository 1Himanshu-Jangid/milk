import React, { useEffect, useState } from 'react';
import { Copy, MessageCircle, X } from 'lucide-react';
import {
  buildWhatsAppBillText,
  buildWhatsAppUrl,
  getMonthLabel,
} from '../utils/format';

export default function WhatsAppBillModal({
  isOpen,
  onClose,
  summary,
  dairyName,
  upiId,
}) {
  const [includeDaily, setIncludeDaily] = useState(true);
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen || !summary) return;
    setPhone(summary.customer.phone || '');
    setMessage(
      buildWhatsAppBillText({
        dairyName: dairyName || 'My Milk Business',
        upiId,
        summary,
        includeDaily,
      })
    );
  }, [isOpen, summary, dairyName, upiId, includeDaily]);

  if (!isOpen || !summary) return null;

  function openWhatsApp() {
    window.open(buildWhatsAppUrl(phone, message), '_blank');
  }

  function copyMsg() {
    navigator.clipboard?.writeText(message);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4 animate-backdrop">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-md w-full shadow-2xl overflow-hidden max-h-[92vh] flex flex-col animate-modal">
        <div className="px-5 py-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-green-700 uppercase">
              Auto-Generated WhatsApp Bill
            </p>
            <h3 className="text-base font-bold text-slate-900">
              {summary.customer.name} — {getMonthLabel(summary.month)}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-slate-400 hover:bg-slate-200/60"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Customer WhatsApp Number
            </label>
            <input
              type="tel"
              placeholder="10-digit mobile number (or leave blank to pick in WhatsApp)"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={includeDaily}
              onChange={(e) => setIncludeDaily(e.target.checked)}
              className="rounded border-slate-300 text-green-600 focus:ring-green-500"
            />
            Include day-by-day milk & ghee dates in message
          </label>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Ready Message (you can edit if needed)
            </label>
            <textarea
              rows={10}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-green-500"
            />
          </div>
        </div>

        <div className="px-5 py-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={copyMsg}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-100"
          >
            <Copy className="w-4 h-4" />
            {copied ? 'Copied!' : 'Copy'}
          </button>

          <button
            type="button"
            onClick={openWhatsApp}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-green-600 hover:bg-green-700 text-white text-sm font-bold shadow-sm"
          >
            <MessageCircle className="w-4 h-4" />
            Open WhatsApp & Click Send
          </button>
        </div>
      </div>
    </div>
  );
}
