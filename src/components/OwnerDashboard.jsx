import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit3,
  ExternalLink,
  IndianRupee,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import EntryEditorModal from './EntryEditorModal';
import {
  buildWhatsAppBillText,
  buildWhatsAppUrl,
  formatGrams,
  formatRupees,
  getCurrentMonthStr,
  getMonthLabel,
  getTodayStr,
  round2,
  shiftMonthStr,
} from '../utils/format';

export default function OwnerDashboard({ onExit, onOpenCustomerCard }) {
  const [tab, setTab] = useState('daily'); // 'daily' | 'bills' | 'customers' | 'settings'
  const [month, setMonth] = useState(getCurrentMonthStr());
  const [date, setDate] = useState(getTodayStr());
  const [filterGroup, setFilterGroup] = useState('all'); // 'all' | 'cow' | 'buffalo' | 'ghee' | 'pending'
  const [search, setSearch] = useState('');
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');

  // Modals
  const [entryModal, setEntryModal] = useState({ open: false, customer: null, rates: null, entry: null });
  const [customerModal, setCustomerModal] = useState({ open: false, editing: null });
  const [paymentModal, setPaymentModal] = useState({ open: false, summary: null });

  // Form states
  const [custForm, setCustForm] = useState({ name: '', phone: '', primaryProduct: 'cow' });
  const [payForm, setPayForm] = useState({ amount: '', method: 'UPI', note: '' });
  const [settingsForm, setSettingsForm] = useState({
    dairyName: '',
    ownerPhone: '',
    upiId: '',
    ownerPin: '',
    cow: 65,
    buffalo: 75,
    ghee: 900,
  });

  function showToast(msg) {
    setToast(msg);
    setTimeout(() => setToast(''), 2500);
  }

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/owner/dashboard?month=${month}&date=${date}`);
      const json = await res.json();
      setDashboard(json);
      if (json.settings) {
        setSettingsForm((prev) => ({
          ...prev,
          dairyName: json.settings.dairyName || '',
          ownerPhone: json.settings.ownerPhone || '',
          upiId: json.settings.upiId || '',
          cow: json.settings.rates?.cow ?? 65,
          buffalo: json.settings.rates?.buffalo ?? 75,
          ghee: json.settings.rates?.ghee ?? 900,
        }));
      }
    } finally {
      setLoading(false);
    }
  }, [month, date]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  // Keep month synced when changing daily date
  function handleDateChange(newDate) {
    setDate(newDate);
    if (newDate && newDate.slice(0, 7) !== month) {
      setMonth(newDate.slice(0, 7));
    }
  }

  const customers = dashboard?.customers || [];
  const pendingEntries = dashboard?.pendingEntries || [];

  const counts = useMemo(() => {
    const c = { all: customers.length, cow: 0, buffalo: 0, ghee: 0, pending: 0 };
    for (const s of customers) {
      if (s.customer.primaryProduct === 'cow') c.cow++;
      else if (s.customer.primaryProduct === 'buffalo') c.buffalo++;
      else if (s.customer.primaryProduct === 'ghee') c.ghee++;
      if (s.dayEntry?.status === 'pending') c.pending++;
    }
    return c;
  }, [customers]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((s) => {
      if (filterGroup === 'cow' && s.customer.primaryProduct !== 'cow') return false;
      if (filterGroup === 'buffalo' && s.customer.primaryProduct !== 'buffalo') return false;
      if (filterGroup === 'ghee' && s.customer.primaryProduct !== 'ghee') return false;
      if (filterGroup === 'pending' && s.dayEntry?.status !== 'pending') return false;
      if (q) {
        const matchName = s.customer.name.toLowerCase().includes(q);
        const matchPhone = (s.customer.phone || '').includes(q);
        if (!matchName && !matchPhone) return false;
      }
      return true;
    });
  }, [customers, filterGroup, search]);

  const monthlyTotals = useMemo(() => {
    let cowLiters = 0;
    let buffaloLiters = 0;
    let gheeGrams = 0;
    let totalBill = 0;
    let totalPaid = 0;
    let balanceDue = 0;

    for (const s of customers) {
      cowLiters = round2(cowLiters + s.cowLiters);
      buffaloLiters = round2(buffaloLiters + s.buffaloLiters);
      gheeGrams += s.gheeGrams;
      totalBill = round2(totalBill + s.totalBill);
      totalPaid = round2(totalPaid + s.totalPaid);
      balanceDue = round2(balanceDue + s.balanceDue);
    }

    return { cowLiters, buffaloLiters, gheeGrams, totalBill, totalPaid, balanceDue };
  }, [customers]);

  async function confirmEntry(entryId) {
    await fetch('/api/entries/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entryId }),
    });
    showToast('Entry confirmed');
    loadDashboard();
  }

  async function confirmAllPending() {
    await fetch('/api/entries/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ all: true }),
    });
    showToast('All pending customer entries confirmed!');
    loadDashboard();
  }

  function openAddCustomer() {
    setCustForm({ name: '', phone: '', primaryProduct: 'cow' });
    setCustomerModal({ open: true, editing: null });
  }

  function openEditCustomer(cust) {
    setCustForm({
      name: cust.name,
      phone: cust.phone,
      primaryProduct: cust.primaryProduct,
    });
    setCustomerModal({ open: true, editing: cust });
  }

  async function saveCustomer(e) {
    e.preventDefault();
    if (!custForm.name.trim()) return;
    if (customerModal.editing) {
      await fetch(`/api/owner/customers/${customerModal.editing.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(custForm),
      });
      showToast('Customer updated');
    } else {
      await fetch('/api/owner/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(custForm),
      });
      showToast('Customer added');
    }
    setCustomerModal({ open: false, editing: null });
    loadDashboard();
  }

  async function deleteCustomer(cust) {
    if (!window.confirm(`Delete ${cust.name} and all their records?`)) return;
    await fetch(`/api/owner/customers/${cust.id}`, { method: 'DELETE' });
    showToast('Customer deleted');
    loadDashboard();
  }

  async function submitPayment(e) {
    e.preventDefault();
    if (!paymentModal.summary) return;
    await fetch('/api/payments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerId: paymentModal.summary.customer.id,
        month,
        amount: Number(payForm.amount),
        method: payForm.method,
        date: getTodayStr(),
        note: payForm.note,
      }),
    });
    setPaymentModal({ open: false, summary: null });
    showToast('Payment recorded');
    loadDashboard();
  }

  async function saveSettings(e) {
    e.preventDefault();
    await fetch('/api/owner/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dairyName: settingsForm.dairyName,
        ownerPhone: settingsForm.ownerPhone,
        upiId: settingsForm.upiId,
        ownerPin: settingsForm.ownerPin || undefined,
        rates: {
          cow: Number(settingsForm.cow),
          buffalo: Number(settingsForm.buffalo),
          ghee: Number(settingsForm.ghee),
        },
      }),
    });
    showToast('Settings & rates saved');
    loadDashboard();
  }

  async function handleDemoReset() {
    if (!window.confirm('Restore 28 demo customers & December sample entries?')) return;
    await fetch('/api/demo/reset', { method: 'POST' });
    showToast('Demo data restored');
    loadDashboard();
  }

  async function handleClearAll() {
    if (!window.confirm('Clear ALL sample customers and entries to start fresh for your real dairy?')) {
      return;
    }
    await fetch('/api/demo/clear', { method: 'POST' });
    showToast('Cleared all data — ready for your customers!');
    loadDashboard();
  }

  function getCardUrl(token) {
    return `${window.location.origin}/?card=${encodeURIComponent(token)}`;
  }

  function copyCardLink(cust) {
    navigator.clipboard?.writeText(getCardUrl(cust.token));
    showToast(`Copied Milk Card link for ${cust.name}`);
  }

  function shareCardOnWhatsApp(cust) {
    const url = getCardUrl(cust.token);
    const msg = `Namaste ${cust.name} ji,\nHere is your personal *My Milk Card* link from *${dashboard?.settings?.dairyName}*:\n${url}\n\nWhenever you buy milk or ghee, you can log it here and check your daily calendar & monthly bill anytime.`;
    window.open(buildWhatsAppUrl(cust.phone, msg), '_blank');
  }

  function sendWhatsAppBill(summary) {
    const text = buildWhatsAppBillText({
      dairyName: dashboard?.settings?.dairyName || 'Dairy',
      upiId: dashboard?.settings?.upiId,
      summary,
      cardUrl: getCardUrl(summary.customer.token),
    });
    window.open(buildWhatsAppUrl(summary.customer.phone, text), '_blank');
  }

  function copyBillText(summary) {
    const text = buildWhatsAppBillText({
      dairyName: dashboard?.settings?.dairyName || 'Dairy',
      upiId: dashboard?.settings?.upiId,
      summary,
      cardUrl: getCardUrl(summary.customer.token),
    });
    navigator.clipboard?.writeText(text);
    showToast(`Copied WhatsApp bill for ${summary.customer.name}`);
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      {/* Top Navbar */}
      <header className="bg-slate-900 text-white sticky top-0 z-30 shadow-md">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onExit}
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20"
              title="Back to Portal"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                Owner Dashboard
              </p>
              <h1 className="text-base sm:text-lg font-bold">
                {dashboard?.settings?.dairyName || 'Milk Khata'}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={openAddCustomer}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-dairy-600 hover:bg-dairy-500 text-xs sm:text-sm font-bold"
          >
            <UserPlus className="w-4 h-4" />
            <span className="hidden sm:inline">Add Customer</span>
            <span className="sm:hidden">Add</span>
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-5xl mx-auto px-4 flex gap-1 border-t border-slate-800 overflow-x-auto">
          {[
            { id: 'daily', label: 'Daily Attendance', icon: Calendar, badge: pendingEntries.length },
            { id: 'bills', label: 'Monthly Bills', icon: IndianRupee },
            { id: 'customers', label: `Customers (${customers.length})`, icon: Users },
            { id: 'settings', label: 'Rates & Settings', icon: Settings },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs sm:text-sm font-semibold border-b-2 whitespace-nowrap transition ${
                  active
                    ? 'border-emerald-400 text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
                {item.badge > 0 && (
                  <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-amber-500 text-slate-950">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-lg text-sm font-semibold">
          {toast}
        </div>
      )}

      <main className="max-w-5xl mx-auto px-4 pt-5 space-y-5">
        {/* Pending Approvals Alert Banner */}
        {pendingEntries.length > 0 && tab === 'daily' && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-amber-900">
                {pendingEntries.length} customer-logged {pendingEntries.length === 1 ? 'entry' : 'entries'} waiting for your confirmation
              </p>
              <p className="text-xs text-amber-700">
                Customers logged their milk/ghee purchase. Review below or confirm all in 1 tap.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFilterGroup('pending')}
                className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 text-xs font-semibold hover:bg-amber-100"
              >
                Show Pending
              </button>
              <button
                type="button"
                onClick={confirmAllPending}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold"
              >
                <CheckCheck className="w-4 h-4" />
                Confirm All ({pendingEntries.length})
              </button>
            </div>
          </div>
        )}

        {/* TAB 1: DAILY ATTENDANCE */}
        {tab === 'daily' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-1.5 shadow-xs">
                <span className="text-xs font-semibold text-slate-500">Date:</span>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => handleDateChange(e.target.value)}
                  className="text-sm font-bold text-slate-900 focus:outline-none"
                />
              </div>

              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search customer..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-dairy-500"
                />
              </div>
            </div>

            {/* Filter Pills */}
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'all', label: `All (${counts.all})` },
                { id: 'cow', label: `Cow Milk (${counts.cow})` },
                { id: 'buffalo', label: `Buffalo Milk (${counts.buffalo})` },
                { id: 'ghee', label: `Ghee (${counts.ghee})` },
                { id: 'pending', label: `Needs Approval (${counts.pending})` },
              ].map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilterGroup(pill.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition ${
                    filterGroup === pill.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            {loading && !dashboard ? (
              <p className="text-sm text-slate-500 py-8 text-center">Loading attendance...</p>
            ) : filteredCustomers.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
                <p className="font-semibold text-slate-700">No customers match this filter</p>
                <p className="text-xs text-slate-500">
                  Add a customer or change the filter above.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredCustomers.map((s) => {
                  const e = s.dayEntry;
                  const isPending = e?.status === 'pending';
                  const hasEntry = Boolean(e);
                  const dayAmt = e
                    ? round2(
                        (e.cowLiters || 0) * s.rates.cow +
                          (e.buffaloLiters || 0) * s.rates.buffalo +
                          ((e.gheeGrams || 0) / 1000) * s.rates.ghee
                      )
                    : 0;

                  return (
                    <div
                      key={s.customer.id}
                      className={`bg-white rounded-2xl border p-4 flex items-center justify-between gap-3 transition ${
                        isPending
                          ? 'border-amber-300 bg-amber-50/30'
                          : hasEntry
                          ? 'border-emerald-200'
                          : 'border-slate-200'
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-slate-900 truncate">
                            {s.customer.name}
                          </h3>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                              s.customer.primaryProduct === 'cow'
                                ? 'bg-emerald-100 text-emerald-800'
                                : s.customer.primaryProduct === 'buffalo'
                                ? 'bg-indigo-100 text-indigo-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {s.customer.primaryProduct}
                          </span>
                        </div>

                        {hasEntry ? (
                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            {e.cowLiters > 0 && (
                              <span className="font-semibold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded">
                                {e.cowLiters}L Cow
                              </span>
                            )}
                            {e.buffaloLiters > 0 && (
                              <span className="font-semibold text-indigo-800 bg-indigo-100 px-2 py-0.5 rounded">
                                {e.buffaloLiters}L Buffalo
                              </span>
                            )}
                            {e.gheeGrams > 0 && (
                              <span className="font-semibold text-amber-800 bg-amber-100 px-2 py-0.5 rounded">
                                {formatGrams(e.gheeGrams)} Ghee
                              </span>
                            )}
                            <span className="font-bold text-slate-700">
                              • {formatRupees(dayAmt)}
                            </span>
                            {isPending && (
                              <span className="text-[11px] font-semibold text-amber-700">
                                (Customer logged)
                              </span>
                            )}
                          </div>
                        ) : (
                          <p className="text-xs text-slate-400">
                            Empty (₹0 counted)
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {isPending && (
                          <button
                            type="button"
                            onClick={() => confirmEntry(e.id)}
                            title="Confirm customer entry"
                            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Confirm
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setEntryModal({
                              open: true,
                              customer: s.customer,
                              rates: s.rates,
                              entry: e || null,
                            })
                          }
                          className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700"
                        >
                          {hasEntry ? 'Edit' : '+ Log'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: MONTHLY BILLS */}
        {tab === 'bills' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 bg-white border border-slate-200 rounded-xl p-1 shadow-xs">
                <button
                  type="button"
                  onClick={() => setMonth((m) => shiftMonthStr(m, -1))}
                  className="p-2 rounded-lg hover:bg-slate-100"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-2 text-sm font-bold text-slate-800">
                  {getMonthLabel(month)}
                </span>
                <button
                  type="button"
                  onClick={() => setMonth((m) => shiftMonthStr(m, 1))}
                  className="p-2 rounded-lg hover:bg-slate-100"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search customer..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-dairy-500"
                />
              </div>
            </div>

            {/* Aggregate Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
                <p className="text-xs font-semibold text-emerald-700">Total Cow Milk</p>
                <p className="text-lg font-extrabold text-slate-900 mt-1">
                  {monthlyTotals.cowLiters} L
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
                <p className="text-xs font-semibold text-indigo-700">Total Buffalo Milk</p>
                <p className="text-lg font-extrabold text-slate-900 mt-1">
                  {monthlyTotals.buffaloLiters} L
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
                <p className="text-xs font-semibold text-amber-700">Total Ghee</p>
                <p className="text-lg font-extrabold text-slate-900 mt-1">
                  {formatGrams(monthlyTotals.gheeGrams)}
                </p>
              </div>
              <div className="bg-slate-900 text-white rounded-2xl p-3.5">
                <p className="text-xs font-semibold text-emerald-400">Total Monthly Due</p>
                <p className="text-lg font-extrabold mt-1">
                  {formatRupees(monthlyTotals.balanceDue)}
                </p>
                <p className="text-[11px] text-slate-300">
                  Billed {formatRupees(monthlyTotals.totalBill)} • Paid {formatRupees(monthlyTotals.totalPaid)}
                </p>
              </div>
            </div>

            {/* Customer Billing List */}
            <div className="space-y-2.5">
              {filteredCustomers.map((s) => (
                <div
                  key={s.customer.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-slate-900">{s.customer.name}</h3>
                      <span className="text-xs text-slate-400">{s.customer.phone}</span>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs text-slate-600">
                      {s.cowLiters > 0 && (
                        <span>
                          Cow: <strong>{s.cowLiters}L</strong> ({formatRupees(s.cowAmount)})
                        </span>
                      )}
                      {s.buffaloLiters > 0 && (
                        <span>
                          Buffalo: <strong>{s.buffaloLiters}L</strong> ({formatRupees(s.buffaloAmount)})
                        </span>
                      )}
                      {s.gheeGrams > 0 && (
                        <span>
                          Ghee: <strong>{formatGrams(s.gheeGrams)}</strong> ({formatRupees(s.gheeAmount)})
                        </span>
                      )}
                      {s.activeDays === 0 && <span className="text-slate-400">No purchases this month</span>}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2">
                    <div className="text-left sm:text-right mr-2">
                      <p className="text-xs text-slate-500">
                        Bill {formatRupees(s.totalBill)} • Paid {formatRupees(s.totalPaid)}
                      </p>
                      <p className="text-base font-extrabold text-slate-900">
                        Due: {formatRupees(s.balanceDue)}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenCustomerCard(s.customer.token, 'owner')}
                      className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      Calendar
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setPayForm({
                          amount: s.balanceDue > 0 ? String(s.balanceDue) : '',
                          method: 'UPI',
                          note: '',
                        });
                        setPaymentModal({ open: true, summary: s });
                      }}
                      className="px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                    >
                      + Pay
                    </button>

                    <button
                      type="button"
                      onClick={() => sendWhatsAppBill(s)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-bold"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      WhatsApp Bill
                    </button>

                    <button
                      type="button"
                      onClick={() => copyBillText(s)}
                      title="Copy WhatsApp message"
                      className="p-2 rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-100"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: CUSTOMERS */}
        {tab === 'customers' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search customers..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                />
              </div>
              <button
                type="button"
                onClick={openAddCustomer}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-dairy-600 hover:bg-dairy-700 text-white text-sm font-bold"
              >
                <Plus className="w-4 h-4" /> New Customer
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredCustomers.map(({ customer: c }) => (
                <div
                  key={c.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-slate-900">{c.name}</h3>
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                          {c.primaryProduct}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Phone: {c.phone || 'Not added'} • Card ID: <span className="font-mono">{c.token}</span>
                      </p>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditCustomer(c)}
                        className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
                        title="Edit customer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteCustomer(c)}
                        className="p-2 rounded-lg text-rose-500 hover:bg-rose-50"
                        title="Delete customer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => shareCardOnWhatsApp(c)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-green-600 hover:bg-green-700 text-white text-xs font-bold"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      Send Link on WhatsApp
                    </button>
                    <button
                      type="button"
                      onClick={() => copyCardLink(c)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Copy Link
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenCustomerCard(c.token, 'customer')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-dairy-700 hover:bg-dairy-50"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Preview Card
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: SETTINGS & RATES */}
        {tab === 'settings' && (
          <div className="max-w-xl space-y-5">
            <form
              onSubmit={saveSettings}
              className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4"
            >
              <h2 className="text-base font-bold text-slate-900">Dairy Profile & Default Rates</h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Dairy Business Name
                  </label>
                  <input
                    type="text"
                    value={settingsForm.dairyName}
                    onChange={(e) => setSettingsForm({ ...settingsForm, dairyName: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Owner Phone
                  </label>
                  <input
                    type="text"
                    value={settingsForm.ownerPhone}
                    onChange={(e) => setSettingsForm({ ...settingsForm, ownerPhone: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    UPI ID (shown on bills)
                  </label>
                  <input
                    type="text"
                    value={settingsForm.upiId}
                    onChange={(e) => setSettingsForm({ ...settingsForm, upiId: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    New Owner PIN (optional)
                  </label>
                  <input
                    type="password"
                    placeholder="Keep existing (default 1234)"
                    value={settingsForm.ownerPin}
                    onChange={(e) => setSettingsForm({ ...settingsForm, ownerPin: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-semibold text-emerald-700 mb-1">
                    Cow Milk (₹/L)
                  </label>
                  <input
                    type="number"
                    value={settingsForm.cow}
                    onChange={(e) => setSettingsForm({ ...settingsForm, cow: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-indigo-700 mb-1">
                    Buffalo Milk (₹/L)
                  </label>
                  <input
                    type="number"
                    value={settingsForm.buffalo}
                    onChange={(e) => setSettingsForm({ ...settingsForm, buffalo: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-amber-700 mb-1">
                    Ghee (₹/kg)
                  </label>
                  <input
                    type="number"
                    value={settingsForm.ghee}
                    onChange={(e) => setSettingsForm({ ...settingsForm, ghee: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-dairy-600 hover:bg-dairy-700 text-white text-sm font-bold"
              >
                Save Settings
              </button>
            </form>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Storage Status</h3>
              {dashboard?.storage?.mode === 'vercel-tmp' ? (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 space-y-1">
                  <p className="font-bold">Temporary Cloud Storage (/tmp)</p>
                  <p>
                    Right now this Vercel site uses temporary memory that can reset after idle restarts. To save customer data permanently for free, add <strong>Upstash Redis</strong> from Vercel Dashboard → Storage (sets <code>KV_REST_API_URL</code> & <code>KV_REST_API_TOKEN</code> automatically).
                  </p>
                </div>
              ) : (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900">
                  <p className="font-bold">
                    Permanent Storage Active ({dashboard?.storage?.mode === 'upstash-redis' ? 'Upstash Redis Cloud' : 'Local / VPS Disk'})
                  </p>
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Demo & Data Management</h3>
              <p className="text-xs text-slate-600">
                Want to start entering your own real 28+ customers? Clear the demo data or reset it anytime while testing.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleDemoReset}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Restore 28-Customer Demo
                </button>
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 text-xs font-bold text-rose-700 hover:bg-rose-100"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Clear All Demo Data (Start Fresh)
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Entry Editor Modal (Owner mode) */}
      <EntryEditorModal
        isOpen={entryModal.open}
        onClose={() => setEntryModal({ open: false, customer: null, rates: null, entry: null })}
        date={date}
        customer={entryModal.customer}
        rates={entryModal.rates}
        entry={entryModal.entry}
        actor="owner"
        onSaved={() => {
          showToast('Saved entry');
          loadDashboard();
        }}
      />

      {/* Add/Edit Customer Modal */}
      {customerModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={saveCustomer}
            className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-2xl"
          >
            <h3 className="text-lg font-bold text-slate-900">
              {customerModal.editing ? 'Edit Customer' : 'Add New Customer'}
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Ramesh Sharma"
                  value={custForm.name}
                  onChange={(e) => setCustForm({ ...custForm, name: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  WhatsApp / Phone Number
                </label>
                <input
                  type="tel"
                  placeholder="10-digit mobile number"
                  value={custForm.phone}
                  onChange={(e) => setCustForm({ ...custForm, phone: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Main Product Group
                </label>
                <select
                  value={custForm.primaryProduct}
                  onChange={(e) => setCustForm({ ...custForm, primaryProduct: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="cow">Cow Milk</option>
                  <option value="buffalo">Buffalo Milk</option>
                  <option value="ghee">Ghee</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCustomerModal({ open: false, editing: null })}
                className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-dairy-600 text-white text-sm font-bold"
              >
                Save Customer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Payment Modal */}
      {paymentModal.open && paymentModal.summary && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={submitPayment}
            className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-2xl"
          >
            <div>
              <h3 className="text-lg font-bold text-slate-900">Record Payment</h3>
              <p className="text-xs text-slate-500">
                {paymentModal.summary.customer.name} • Due: {formatRupees(paymentModal.summary.balanceDue)}
              </p>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Amount (₹)
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  step="any"
                  value={payForm.amount}
                  onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Method</label>
                <select
                  value={payForm.method}
                  onChange={(e) => setPayForm({ ...payForm, method: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Bank">Bank Transfer</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Note</label>
                <input
                  type="text"
                  placeholder="Optional note"
                  value={payForm.note}
                  onChange={(e) => setPayForm({ ...payForm, note: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPaymentModal({ open: false, summary: null })}
                className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-bold"
              >
                Save Payment
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
