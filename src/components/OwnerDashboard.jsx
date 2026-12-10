import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  Eye,
  IndianRupee,
  Mail,
  MessageCircle,
  Milk,
  Plus,
  Search,
  Settings,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import CustomerMonthModal from './CustomerMonthModal';
import EntryEditorModal from './EntryEditorModal';
import WhatsAppBillModal from './WhatsAppBillModal';
import {
  buildWhatsAppBillText,
  buildWhatsAppUrl,
  formatGrams,
  formatPrettyDate,
  formatRupees,
  getCurrentMonthStr,
  getMonthLabel,
  getTodayStr,
  round2,
  shiftDateStr,
  shiftMonthStr,
} from '../utils/format';

export default function OwnerDashboard() {
  const [tab, setTab] = useState('daily'); // 'daily' | 'bills' | 'customers' | 'settings'
  const [month, setMonth] = useState(getCurrentMonthStr());
  const [date, setDate] = useState(getTodayStr());
  const [filterGroup, setFilterGroup] = useState('all'); // 'all' | 'cow' | 'buffalo' | 'ghee'
  const [search, setSearch] = useState('');
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');

  // Modals
  const [entryModal, setEntryModal] = useState({ open: false, customer: null, rates: null, entry: null });
  const [monthModal, setMonthModal] = useState({ open: false, customerId: null });
  const [whatsappModal, setWhatsappModal] = useState({ open: false, summary: null });
  const [customerModal, setCustomerModal] = useState({ open: false, editing: null });
  const [paymentModal, setPaymentModal] = useState({ open: false, summary: null });

  // Form states
  const [custForm, setCustForm] = useState({ name: '', phone: '', primaryProduct: 'cow' });
  const [payForm, setPayForm] = useState({ amount: '', method: 'Cash', note: '' });
  const [settingsForm, setSettingsForm] = useState({
    dairyName: '',
    ownerPhone: '',
    upiId: '',
    backupEmail: '',
    cow: 65,
    buffalo: 75,
    ghee: 900,
  });
  const [sendingEmail, setSendingEmail] = useState(false);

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
          backupEmail: json.settings.backupEmail || '',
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

  function handleDateChange(newDate) {
    setDate(newDate);
    if (newDate && newDate.slice(0, 7) !== month) {
      setMonth(newDate.slice(0, 7));
    }
  }

  const customers = dashboard?.customers || [];

  const counts = useMemo(() => {
    const c = { all: customers.length, cow: 0, buffalo: 0, ghee: 0 };
    for (const s of customers) {
      if (s.customer.primaryProduct === 'cow') c.cow++;
      else if (s.customer.primaryProduct === 'buffalo') c.buffalo++;
      else if (s.customer.primaryProduct === 'ghee') c.ghee++;
    }
    return c;
  }, [customers]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((s) => {
      if (filterGroup !== 'all' && s.customer.primaryProduct !== filterGroup) return false;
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
    let cowAmount = 0;
    let buffaloAmount = 0;
    let gheeAmount = 0;
    let totalBill = 0;
    let totalPaid = 0;
    let balanceDue = 0;

    for (const s of customers) {
      cowLiters = round2(cowLiters + s.cowLiters);
      buffaloLiters = round2(buffaloLiters + s.buffaloLiters);
      gheeGrams += s.gheeGrams;
      cowAmount = round2(cowAmount + s.cowAmount);
      buffaloAmount = round2(buffaloAmount + s.buffaloAmount);
      gheeAmount = round2(gheeAmount + s.gheeAmount);
      totalBill = round2(totalBill + s.totalBill);
      totalPaid = round2(totalPaid + s.totalPaid);
      balanceDue = round2(balanceDue + s.balanceDue);
    }

    return {
      cowLiters,
      buffaloLiters,
      gheeGrams,
      cowAmount,
      buffaloAmount,
      gheeAmount,
      totalBill,
      totalPaid,
      balanceDue,
    };
  }, [customers]);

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
    showToast('Payment saved');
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
        backupEmail: settingsForm.backupEmail,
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

  async function sendBackupToGmail() {
    let email = settingsForm.backupEmail?.trim();
    if (!email) {
      email = window.prompt('Enter your Gmail address to save this backup:') || '';
      if (!email.trim()) return;
      setSettingsForm((p) => ({ ...p, backupEmail: email.trim() }));
      await fetch('/api/owner/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ backupEmail: email.trim() }),
      });
    }

    setSendingEmail(true);
    try {
      const res = await fetch('/api/owner/email-backup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month, toEmail: email.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Could not send Gmail backup');
        return;
      }
      if (data.sentViaSmtp) {
        showToast(`Backup sent to ${data.toEmail}`);
      } else if (data.gmailComposeUrl) {
        window.open(data.gmailComposeUrl, '_blank');
        showToast('Opened Gmail with your backup summary');
      }
    } finally {
      setSendingEmail(false);
    }
  }

  async function handleRestoreFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await fetch('/api/owner/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Invalid backup file');
        return;
      }
      showToast(`Restored ${data.customerCount} customers & ${data.entryCount} entries`);
      loadDashboard();
    } catch {
      showToast('Could not read backup file');
    }
  }

  async function handleClearAll() {
    if (!window.confirm('Delete ALL customers, entries, and payments?')) return;
    await fetch('/api/owner/clear', { method: 'POST' });
    showToast('All data cleared');
    loadDashboard();
  }

  function sendWhatsAppBill(summary) {
    const text = buildWhatsAppBillText({
      dairyName: dashboard?.settings?.dairyName || 'My Milk Business',
      upiId: dashboard?.settings?.upiId,
      summary,
    });
    window.open(buildWhatsAppUrl(summary.customer.phone, text), '_blank');
  }

  function copyBillText(summary) {
    const text = buildWhatsAppBillText({
      dairyName: dashboard?.settings?.dairyName || 'My Milk Business',
      upiId: dashboard?.settings?.upiId,
      summary,
    });
    navigator.clipboard?.writeText(text);
    showToast(`Copied bill for ${summary.customer.name}`);
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <header className="bg-slate-900 text-white sticky top-0 z-30 shadow-md">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-dairy-600 text-white">
              <Milk className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold">
                {dashboard?.settings?.dairyName || 'My Milk Business'}
              </h1>
              <p className="text-[11px] text-slate-400">
                Cow ₹{dashboard?.settings?.rates?.cow ?? 65}/L • Buffalo ₹{dashboard?.settings?.rates?.buffalo ?? 75}/L • Ghee ₹{dashboard?.settings?.rates?.ghee ?? 900}/kg
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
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
        </div>

        {/* 3 Clean Tabs */}
        <div className="max-w-5xl mx-auto px-4 flex gap-1 border-t border-slate-800 overflow-x-auto">
          {[
            { id: 'daily', label: 'Daily Entry', icon: Calendar },
            { id: 'bills', label: 'Monthly Money', icon: IndianRupee },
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
        {/* Empty state when user has 0 customers */}
        {!loading && customers.length === 0 && tab !== 'settings' && (
          <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center space-y-4 shadow-xs">
            <div className="w-12 h-12 rounded-2xl bg-dairy-100 text-dairy-700 flex items-center justify-center mx-auto">
              <Users className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-slate-900">Add your milk & ghee customers</h2>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                Add your Cow Milk, Buffalo Milk, and Ghee customers here. Every day starts empty (₹0), and you enter only what each customer buys.
              </p>
            </div>
            <button
              type="button"
              onClick={openAddCustomer}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-dairy-600 hover:bg-dairy-700 text-white font-bold text-sm"
            >
              <UserPlus className="w-4 h-4" />
              Add Your First Customer
            </button>
          </div>
        )}

        {/* TAB 1: DAILY ENTRY */}
        {tab === 'daily' && customers.length > 0 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-1 shadow-xs">
                <button
                  type="button"
                  onClick={() => handleDateChange(shiftDateStr(date, -1))}
                  className="p-2 rounded-lg hover:bg-slate-100"
                  title="Previous day"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => handleDateChange(e.target.value)}
                  className="text-sm font-bold text-slate-900 px-1 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleDateChange(shiftDateStr(date, 1))}
                  className="p-2 rounded-lg hover:bg-slate-100"
                  title="Next day"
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

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'all', label: `All (${counts.all})` },
                  { id: 'cow', label: `Cow Milk (${counts.cow})` },
                  { id: 'buffalo', label: `Buffalo Milk (${counts.buffalo})` },
                  { id: 'ghee', label: `Ghee (${counts.ghee})` },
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
              <p className="text-xs text-slate-500">
                {formatPrettyDate(date)} • Empty = ₹0
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredCustomers.map((s) => {
                const e = s.dayEntry;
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
                      hasEntry ? 'border-emerald-200' : 'border-slate-200'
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
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400">
                          Empty (₹0)
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setMonthModal({ open: true, customerId: s.customer.id })}
                        className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                        title="View month calendar"
                      >
                        <Calendar className="w-3.5 h-3.5" />
                      </button>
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
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold ${
                          hasEntry
                            ? 'border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800'
                            : 'bg-dairy-600 hover:bg-dairy-700 text-white'
                        }`}
                      >
                        {hasEntry ? 'Edit' : '+ Log'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: MONTHLY MONEY CALCULATION */}
        {tab === 'bills' && customers.length > 0 && (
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

              <div className="flex items-center gap-2 flex-1 justify-end">
                <div className="relative flex-1 min-w-[180px] max-w-xs">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search customer..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                  />
                </div>
                <button
                  type="button"
                  disabled={sendingEmail}
                  onClick={sendBackupToGmail}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shrink-0 disabled:opacity-50"
                >
                  <Mail className="w-3.5 h-3.5" />
                  {sendingEmail ? 'Sending...' : 'Save to Gmail'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
                <p className="text-xs font-semibold text-emerald-700">Cow Milk</p>
                <p className="text-lg font-extrabold text-slate-900 mt-1">
                  {monthlyTotals.cowLiters} L
                </p>
                <p className="text-xs text-slate-500">{formatRupees(monthlyTotals.cowAmount)}</p>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
                <p className="text-xs font-semibold text-indigo-700">Buffalo Milk</p>
                <p className="text-lg font-extrabold text-slate-900 mt-1">
                  {monthlyTotals.buffaloLiters} L
                </p>
                <p className="text-xs text-slate-500">{formatRupees(monthlyTotals.buffaloAmount)}</p>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
                <p className="text-xs font-semibold text-amber-700">Ghee</p>
                <p className="text-lg font-extrabold text-slate-900 mt-1">
                  {formatGrams(monthlyTotals.gheeGrams)}
                </p>
                <p className="text-xs text-slate-500">{formatRupees(monthlyTotals.gheeAmount)}</p>
              </div>
              <div className="bg-slate-900 text-white rounded-2xl p-3.5">
                <p className="text-xs font-semibold text-emerald-400">Total Due</p>
                <p className="text-lg font-extrabold mt-1">
                  {formatRupees(monthlyTotals.balanceDue)}
                </p>
                <p className="text-[11px] text-slate-300">
                  Total {formatRupees(monthlyTotals.totalBill)} • Paid {formatRupees(monthlyTotals.totalPaid)}
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              {filteredCustomers.map((s) => (
                <div
                  key={s.customer.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-slate-900">{s.customer.name}</h3>
                      {s.customer.phone && (
                        <span className="text-xs text-slate-400">{s.customer.phone}</span>
                      )}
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
                      {s.activeDays === 0 && (
                        <span className="text-slate-400">No entries this month (₹0)</span>
                      )}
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
                      onClick={() => setMonthModal({ open: true, customerId: s.customer.id })}
                      className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      Day-by-Day
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setPayForm({
                          amount: s.balanceDue > 0 ? String(s.balanceDue) : '',
                          method: 'Cash',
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
                      title="Open WhatsApp with ready bill (just click Send)"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-bold"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      Send Bill
                    </button>

                    <button
                      type="button"
                      onClick={() => setWhatsappModal({ open: true, summary: s })}
                      title="Preview or edit WhatsApp message"
                      className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => copyBillText(s)}
                      title="Copy bill text"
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
        {tab === 'customers' && customers.length > 0 && (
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
                <Plus className="w-4 h-4" /> Add Customer
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredCustomers.map(({ customer: c }) => (
                <div
                  key={c.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-slate-900">{c.name}</h3>
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        {c.primaryProduct}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {c.phone || 'No phone number'}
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
              <h2 className="text-base font-bold text-slate-900">Dairy Rates & Settings</h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Dairy Name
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
                    UPI ID (shown on WhatsApp bills)
                  </label>
                  <input
                    type="text"
                    value={settingsForm.upiId}
                    onChange={(e) => setSettingsForm({ ...settingsForm, upiId: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Your Gmail Address (for backups & monthly summary)
                  </label>
                  <input
                    type="email"
                    placeholder="e.g. yourname@gmail.com"
                    value={settingsForm.backupEmail}
                    onChange={(e) => setSettingsForm({ ...settingsForm, backupEmail: e.target.value })}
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
              <h3 className="text-sm font-bold text-slate-900">Save & Backup to Gmail / Google</h3>
              <p className="text-xs text-slate-600">
                Save your customers and daily entries directly to your Gmail inbox or download a backup file to restore anytime.
              </p>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={sendingEmail}
                  onClick={sendBackupToGmail}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50"
                >
                  <Mail className="w-3.5 h-3.5" />
                  {sendingEmail ? 'Sending...' : 'Send Backup to Gmail'}
                </button>

                <a
                  href="/api/owner/export"
                  download
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Backup (.json)
                </a>

                <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  Restore Backup (.json)
                  <input
                    type="file"
                    accept="application/json,.json"
                    onChange={handleRestoreFile}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="pt-2 border-t border-slate-100">
                <p className="text-xs font-semibold text-slate-700 mb-1.5">Database Mode</p>
                {dashboard?.storage?.mode === 'vercel-tmp' ? (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 space-y-1.5">
                    <p className="font-bold">Temporary Cloud Storage (/tmp)</p>
                    <p>
                      To auto-save every entry permanently to your <strong>Google Account (Google Sheet)</strong> for free, set <code>GOOGLE_SCRIPT_URL</code> in Vercel Environment Variables (script is in <code>deploy/google-apps-script.js</code> on GitHub).
                    </p>
                    <p>
                      To send automatic email backups with attached <code>.json</code> directly to Gmail, set <code>GMAIL_USER</code> and <code>GMAIL_APP_PASSWORD</code> in Vercel.
                    </p>
                  </div>
                ) : (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900">
                    <p className="font-bold">
                      Permanent Storage Active (
                      {dashboard?.storage?.mode === 'google-sheets'
                        ? 'Google Sheet (Your Gmail Account)'
                        : dashboard?.storage?.mode === 'upstash-redis'
                        ? 'Upstash Redis Cloud'
                        : 'Local / VPS Disk'}
                      )
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Reset Data</h3>
              <button
                type="button"
                onClick={handleClearAll}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 text-xs font-bold text-rose-700 hover:bg-rose-100"
              >
                <Trash2 className="w-3.5 h-3.5" /> Clear All Customers & Entries
              </button>
            </div>
          </div>
        )}
      </main>

      <EntryEditorModal
        isOpen={entryModal.open}
        onClose={() => setEntryModal({ open: false, customer: null, rates: null, entry: null })}
        date={date}
        customer={entryModal.customer}
        rates={entryModal.rates}
        entry={entryModal.entry}
        onSaved={() => {
          showToast('Saved');
          loadDashboard();
        }}
      />

      <CustomerMonthModal
        isOpen={monthModal.open}
        onClose={() => setMonthModal({ open: false, customerId: null })}
        customerId={monthModal.customerId}
        initialMonth={month}
        dairyName={dashboard?.settings?.dairyName}
        upiId={dashboard?.settings?.upiId}
        onChanged={loadDashboard}
      />

      <WhatsAppBillModal
        isOpen={whatsappModal.open}
        onClose={() => setWhatsappModal({ open: false, summary: null })}
        summary={whatsappModal.summary}
        dairyName={dashboard?.settings?.dairyName}
        upiId={dashboard?.settings?.upiId}
      />

      {customerModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={saveCustomer}
            className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-2xl"
          >
            <h3 className="text-lg font-bold text-slate-900">
              {customerModal.editing ? 'Edit Customer' : 'Add Customer'}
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
                  Phone Number (optional, for WhatsApp bill)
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
                  Main Product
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
                Save
              </button>
            </div>
          </form>
        </div>
      )}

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
                  <option value="Cash">Cash</option>
                  <option value="UPI">UPI</option>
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
