import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Copy,
  Edit3,
  Eye,
  IndianRupee,
  LogOut,
  MessageCircle,
  Milk,
  Plus,
  Search,
  Settings,
  Smartphone,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  addCustomerToCloud,
  addPaymentToCloud,
  deleteCustomerFromCloud,
  loadDashboardFromCloud,
  saveSettingsToCloud,
  updateCustomerInCloud,
} from '../services/dairyApi';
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

const PRODUCT_META = {
  cow: { label: 'Cow Milk', badgeClass: 'bg-emerald-100 text-emerald-800' },
  buffalo: { label: 'Buffalo Milk', badgeClass: 'bg-indigo-100 text-indigo-800' },
  cowGhee: { label: 'Cow Ghee', badgeClass: 'bg-amber-100 text-amber-800' },
  buffaloGhee: { label: 'Buffalo Ghee', badgeClass: 'bg-orange-100 text-orange-800' },
  ghee: { label: 'Ghee', badgeClass: 'bg-amber-100 text-amber-800' },
};

export default function OwnerDashboard({ user, onSwitchAccount, onSignOut }) {
  const [tab, setTab] = useState('daily'); // 'daily' | 'bills' | 'customers' | 'settings'
  const [month, setMonth] = useState(getCurrentMonthStr());
  const [date, setDate] = useState(getTodayStr());
  const [filterGroup, setFilterGroup] = useState('all'); // 'all' | 'cow' | 'buffalo' | 'ghee'
  const [search, setSearch] = useState('');
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [toast, setToast] = useState('');

  // Modals
  const [entryModal, setEntryModal] = useState({ open: false, customer: null, rates: null, entry: null });
  const [monthModal, setMonthModal] = useState({ open: false, customerId: null });
  const [whatsappModal, setWhatsappModal] = useState({ open: false, summary: null });
  const [customerModal, setCustomerModal] = useState({ open: false, editing: null });
  const [paymentModal, setPaymentModal] = useState({ open: false, summary: null });

  // Form states
  const [custForm, setCustForm] = useState({
    name: '',
    phone: '',
    primaryProduct: 'cow',
    cowRate: '',
    buffaloRate: '',
    cowGheeRate: '',
    buffaloGheeRate: '',
  });
  const [installPrompt, setInstallPrompt] = useState(null);
  const [payForm, setPayForm] = useState({ amount: '', method: 'Cash', note: '' });
  const [settingsForm, setSettingsForm] = useState({
    dairyName: '',
    upiId: '',
    cow: 65,
    buffalo: 75,
    cowGhee: 1000,
    buffaloGhee: 900,
  });

  function showToast(msg) {
    setToast(msg);
    setTimeout(() => setToast(''), 2500);
  }

  const loadDashboard = useCallback(async () => {
    if (!user?.uid) return;
    setLoading(true);
    setLoadError('');
    try {
      const json = await loadDashboardFromCloud(user, month, date);
      setDashboard(json);
      if (json.settings) {
        setSettingsForm({
          dairyName: json.settings.dairyName || '',
          upiId: json.settings.upiId || '',
          cow: json.settings.rates?.cow ?? 65,
          buffalo: json.settings.rates?.buffalo ?? 75,
          cowGhee: json.settings.rates?.cowGhee ?? 1000,
          buffaloGhee: json.settings.rates?.buffaloGhee ?? 900,
        });
      }
    } catch (err) {
      setLoadError(err?.message || 'Could not load cloud data from Firestore');
    } finally {
      setLoading(false);
    }
  }, [user, month, date]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    const onBeforeInstall = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  async function handleInstallApp() {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  }

  function handleDateChange(newDate) {
    if (!newDate || !/^\d{4}-\d{2}-\d{2}$/.test(newDate)) return;
    setDate(newDate);
    if (newDate.slice(0, 7) !== month) {
      setMonth(newDate.slice(0, 7));
    }
  }

  const customers = dashboard?.customers || [];

  const counts = useMemo(() => {
    const c = { all: customers.length, cow: 0, buffalo: 0, cowGhee: 0, buffaloGhee: 0 };
    for (const s of customers) {
      const p = s.customer.primaryProduct;
      if (p === 'cow') c.cow++;
      else if (p === 'buffalo') c.buffalo++;
      else if (p === 'cowGhee') c.cowGhee++;
      else if (p === 'buffaloGhee') c.buffaloGhee++;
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
    let cowGheeGrams = 0;
    let buffaloGheeGrams = 0;
    let cowAmount = 0;
    let buffaloAmount = 0;
    let cowGheeAmount = 0;
    let buffaloGheeAmount = 0;
    let totalBill = 0;
    let totalPaid = 0;
    let balanceDue = 0;

    for (const s of customers) {
      cowLiters = round2(cowLiters + s.cowLiters);
      buffaloLiters = round2(buffaloLiters + s.buffaloLiters);
      cowGheeGrams += s.cowGheeGrams || 0;
      buffaloGheeGrams += s.buffaloGheeGrams || 0;
      cowAmount = round2(cowAmount + s.cowAmount);
      buffaloAmount = round2(buffaloAmount + s.buffaloAmount);
      cowGheeAmount = round2(cowGheeAmount + (s.cowGheeAmount || 0));
      buffaloGheeAmount = round2(buffaloGheeAmount + (s.buffaloGheeAmount || 0));
      totalBill = round2(totalBill + s.totalBill);
      totalPaid = round2(totalPaid + s.totalPaid);
      balanceDue = round2(balanceDue + s.balanceDue);
    }

    return {
      cowLiters,
      buffaloLiters,
      cowGheeGrams,
      buffaloGheeGrams,
      cowAmount,
      buffaloAmount,
      cowGheeAmount,
      buffaloGheeAmount,
      totalBill,
      totalPaid,
      balanceDue,
    };
  }, [customers]);

  function getDefaultRates() {
    return {
      cow: Number(dashboard?.settings?.rates?.cow ?? 65),
      buffalo: Number(dashboard?.settings?.rates?.buffalo ?? 75),
      cowGhee: Number(dashboard?.settings?.rates?.cowGhee ?? 1000),
      buffaloGhee: Number(dashboard?.settings?.rates?.buffaloGhee ?? 900),
    };
  }

  function openAddCustomer() {
    const def = getDefaultRates();
    setCustForm({
      name: '',
      phone: '',
      primaryProduct: 'cow',
      cowRate: String(def.cow),
      buffaloRate: String(def.buffalo),
      cowGheeRate: String(def.cowGhee),
      buffaloGheeRate: String(def.buffaloGhee),
    });
    setCustomerModal({ open: true, editing: null });
  }

  function openEditCustomer(cust) {
    const def = getDefaultRates();
    const cr = cust.customRates || {};
    setCustForm({
      name: cust.name,
      phone: cust.phone,
      primaryProduct: cust.primaryProduct === 'ghee' ? 'cowGhee' : cust.primaryProduct,
      cowRate: String(cr.cow !== undefined ? cr.cow : def.cow),
      buffaloRate: String(cr.buffalo !== undefined ? cr.buffalo : def.buffalo),
      cowGheeRate: String(cr.cowGhee !== undefined ? cr.cowGhee : cr.ghee !== undefined ? cr.ghee : def.cowGhee),
      buffaloGheeRate: String(
        cr.buffaloGhee !== undefined ? cr.buffaloGhee : cr.ghee !== undefined ? cr.ghee : def.buffaloGhee
      ),
    });
    setCustomerModal({ open: true, editing: cust });
  }

  async function saveCustomer(e) {
    e.preventDefault();
    if (!custForm.name.trim()) return;
    const def = getDefaultRates();
    const customRates = {};
    if (custForm.cowRate !== '' && Number(custForm.cowRate) !== def.cow) {
      customRates.cow = custForm.cowRate;
    }
    if (custForm.buffaloRate !== '' && Number(custForm.buffaloRate) !== def.buffalo) {
      customRates.buffalo = custForm.buffaloRate;
    }
    if (custForm.cowGheeRate !== '' && Number(custForm.cowGheeRate) !== def.cowGhee) {
      customRates.cowGhee = custForm.cowGheeRate;
    }
    if (custForm.buffaloGheeRate !== '' && Number(custForm.buffaloGheeRate) !== def.buffaloGhee) {
      customRates.buffaloGhee = custForm.buffaloGheeRate;
    }
    const payload = {
      name: custForm.name,
      phone: custForm.phone,
      primaryProduct: custForm.primaryProduct,
      customRates,
    };
    try {
      if (customerModal.editing) {
        await updateCustomerInCloud(user.uid, customerModal.editing.id, payload);
        showToast('Customer updated');
      } else {
        await addCustomerToCloud(user.uid, payload);
        showToast('Customer added');
      }
      setCustomerModal({ open: false, editing: null });
      loadDashboard();
    } catch (err) {
      showToast(err?.message || 'Error saving customer');
    }
  }

  async function deleteCustomer(cust) {
    if (!window.confirm(`Delete ${cust.name} and all their records?`)) return;
    try {
      await deleteCustomerFromCloud(user.uid, cust.id);
      showToast('Customer deleted');
      loadDashboard();
    } catch (err) {
      showToast(err?.message || 'Error deleting customer');
    }
  }

  async function submitPayment(e) {
    e.preventDefault();
    if (!paymentModal.summary) return;
    try {
      await addPaymentToCloud(user.uid, {
        customerId: paymentModal.summary.customer.id,
        month,
        amount: Number(payForm.amount),
        method: payForm.method,
        date: getTodayStr(),
        note: payForm.note,
      });
      setPaymentModal({ open: false, summary: null });
      showToast('Payment saved');
      loadDashboard();
    } catch (err) {
      showToast(err?.message || 'Error saving payment');
    }
  }

  async function saveSettings(e) {
    e.preventDefault();
    try {
      await saveSettingsToCloud(user.uid, {
        dairyName: settingsForm.dairyName,
        upiId: settingsForm.upiId,
        rates: {
          cow: Number(settingsForm.cow),
          buffalo: Number(settingsForm.buffalo),
          cowGhee: Number(settingsForm.cowGhee),
          buffaloGhee: Number(settingsForm.buffaloGhee),
        },
      });
      showToast('Settings & rates saved');
      loadDashboard();
    } catch (err) {
      showToast(err?.message || 'Error saving settings');
    }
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
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-dairy-600 text-white shrink-0">
              <Milk className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-bold truncate">
                  {dashboard?.settings?.dairyName || 'My Milk Business'}
                </h1>
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                  <Cloud className="w-3 h-3" /> Cloud Saved
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                {user.email} • Cow ₹{dashboard?.settings?.rates?.cow ?? 65}/L • Buf ₹{dashboard?.settings?.rates?.buffalo ?? 75}/L • Cow Ghee ₹{dashboard?.settings?.rates?.cowGhee ?? 1000}/kg • Buf Ghee ₹{dashboard?.settings?.rates?.buffaloGhee ?? 900}/kg
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {installPrompt && (
              <button
                type="button"
                onClick={handleInstallApp}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold"
              >
                <Smartphone className="w-4 h-4" />
                <span className="hidden sm:inline">Install App</span>
              </button>
            )}
            <button
              type="button"
              onClick={openAddCustomer}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-dairy-600 hover:bg-dairy-500 text-xs sm:text-sm font-bold"
            >
              <UserPlus className="w-4 h-4" />
              <span className="hidden sm:inline">Add Customer</span>
              <span className="sm:hidden">Add</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              title={`Sign out (${user.email})`}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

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
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-lg text-sm font-semibold animate-toast">
          {toast}
        </div>
      )}

      <main className="max-w-5xl mx-auto px-4 pt-5 space-y-5">
        {loadError && (
          <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-800">
            <p className="font-bold">Firestore Error</p>
            <p className="text-xs mt-1">{loadError}</p>
          </div>
        )}

        {!loading && !loadError && customers.length === 0 && tab !== 'settings' && (
          <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center space-y-4 shadow-xs animate-card">
            <div className="w-12 h-12 rounded-2xl bg-dairy-100 text-dairy-700 flex items-center justify-center mx-auto">
              <Users className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-slate-900">Add your milk & ghee customers</h2>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                Signed in as <strong>{user.email}</strong>. Everything you add saves directly to your Google Cloud Firestore—even if you switch phones a year later.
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
          <div key="tab-daily" className="space-y-4 animate-tab">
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
                  { id: 'cowGhee', label: `Cow Ghee (${counts.cowGhee})` },
                  { id: 'buffaloGhee', label: `Buffalo Ghee (${counts.buffaloGhee})` },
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
                        ((e.cowGheeGrams || 0) / 1000) * s.rates.cowGhee +
                        ((e.buffaloGheeGrams || 0) / 1000) * s.rates.buffaloGhee
                    )
                  : 0;
                const badge = PRODUCT_META[s.customer.primaryProduct] || PRODUCT_META.cow;

                return (
                  <div
                    key={s.customer.id}
                    className={`bg-white rounded-2xl border p-4 flex items-center justify-between gap-3 card-interactive ${
                      hasEntry ? 'border-emerald-200' : 'border-slate-200'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-slate-900 truncate">
                          {s.customer.name}
                        </h3>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${badge.badgeClass}`}
                        >
                          {badge.label}
                        </span>
                        {s.customer.customRates &&
                          Object.keys(s.customer.customRates).length > 0 && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-100 text-teal-800">
                              Special Rate
                            </span>
                          )}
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
                          {e.cowGheeGrams > 0 && (
                            <span className="font-semibold text-amber-800 bg-amber-100 px-2 py-0.5 rounded">
                              {formatGrams(e.cowGheeGrams)} Cow Ghee
                            </span>
                          )}
                          {e.buffaloGheeGrams > 0 && (
                            <span className="font-semibold text-orange-800 bg-orange-100 px-2 py-0.5 rounded">
                              {formatGrams(e.buffaloGheeGrams)} Buf Ghee
                            </span>
                          )}
                          <span className="font-bold text-slate-700">
                            • {formatRupees(dayAmt)}
                          </span>
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400">Empty (₹0)</p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setMonthModal({ open: true, customerId: s.customer.id })}
                        className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                        title="View day-by-day month"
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
          <div key="tab-bills" className="space-y-4 animate-tab">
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
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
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
                <p className="text-xs font-semibold text-amber-700">Cow Ghee</p>
                <p className="text-lg font-extrabold text-slate-900 mt-1">
                  {formatGrams(monthlyTotals.cowGheeGrams)}
                </p>
                <p className="text-xs text-slate-500">{formatRupees(monthlyTotals.cowGheeAmount)}</p>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
                <p className="text-xs font-semibold text-orange-700">Buffalo Ghee</p>
                <p className="text-lg font-extrabold text-slate-900 mt-1">
                  {formatGrams(monthlyTotals.buffaloGheeGrams)}
                </p>
                <p className="text-xs text-slate-500">{formatRupees(monthlyTotals.buffaloGheeAmount)}</p>
              </div>
              <div className="bg-slate-900 text-white rounded-2xl p-3.5 col-span-2 sm:col-span-1">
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
                  className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 card-interactive"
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
                      {s.cowGheeGrams > 0 && (
                        <span>
                          Cow Ghee: <strong>{formatGrams(s.cowGheeGrams)}</strong> ({formatRupees(s.cowGheeAmount)})
                        </span>
                      )}
                      {s.buffaloGheeGrams > 0 && (
                        <span>
                          Buf Ghee: <strong>{formatGrams(s.buffaloGheeGrams)}</strong> ({formatRupees(s.buffaloGheeAmount)})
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
          <div key="tab-customers" className="space-y-4 animate-tab">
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
              {filteredCustomers.map(({ customer: c, rates }) => {
                const cr = c.customRates || {};
                const hasSpecial = Object.keys(cr).length > 0;
                const badge = PRODUCT_META[c.primaryProduct] || PRODUCT_META.cow;
                return (
                <div
                  key={c.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between gap-3 card-interactive"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-slate-900">{c.name}</h3>
                      <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${badge.badgeClass}`}>
                        {badge.label}
                      </span>
                      {hasSpecial && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-100 text-teal-800">
                          Special Rate
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {c.phone || 'No phone number'}
                      {hasSpecial && (
                        <span className="text-teal-700 font-semibold">
                          {' '}• Cow ₹{rates.cow}/L • Buf ₹{rates.buffalo}/L • Cow Ghee ₹{rates.cowGhee}/kg • Buf Ghee ₹{rates.buffaloGhee}/kg
                        </span>
                      )}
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
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 4: SETTINGS & RATES */}
        {tab === 'settings' && (
          <div key="tab-settings" className="max-w-xl space-y-5 animate-tab">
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
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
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
                    Cow Ghee (₹/kg)
                  </label>
                  <input
                    type="number"
                    value={settingsForm.cowGhee}
                    onChange={(e) => setSettingsForm({ ...settingsForm, cowGhee: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-orange-700 mb-1">
                    Buffalo Ghee (₹/kg)
                  </label>
                  <input
                    type="number"
                    value={settingsForm.buffaloGhee}
                    onChange={(e) => setSettingsForm({ ...settingsForm, buffaloGhee: e.target.value })}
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
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900">Cloud Save Status</h3>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
                  <Cloud className="w-3 h-3" /> Firestore Synced
                </span>
              </div>

              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900 space-y-1">
                <p className="font-bold">Signed in as {user.email}</p>
                <p>
                  All customers, daily milk/ghee entries, and payments auto-save to Google Cloud Firestore under your Gmail account.
                </p>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                {onSwitchAccount && (
                  <button
                    type="button"
                    onClick={onSwitchAccount}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
                  >
                    Switch Google Account
                  </button>
                )}
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      <EntryEditorModal
        isOpen={entryModal.open}
        onClose={() => setEntryModal({ open: false, customer: null, rates: null, entry: null })}
        userId={user.uid}
        date={date}
        customer={entryModal.customer}
        rates={entryModal.rates}
        entry={entryModal.entry}
        onSaved={() => {
          showToast('Saved to cloud');
          loadDashboard();
        }}
      />

      <CustomerMonthModal
        isOpen={monthModal.open}
        onClose={() => setMonthModal({ open: false, customerId: null })}
        user={user}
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 animate-backdrop">
          <form
            onSubmit={saveCustomer}
            className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-2xl animate-modal max-h-[92vh] overflow-y-auto"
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
                  <option value="cowGhee">Cow Ghee</option>
                  <option value="buffaloGhee">Buffalo Ghee</option>
                </select>
              </div>
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <p className="text-xs font-semibold text-slate-700">
                  Special Rates for This Customer <span className="font-normal text-slate-400">(optional)</span>
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-emerald-700 mb-1">
                      Cow Milk (₹/L)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      placeholder={`₹${dashboard?.settings?.rates?.cow ?? 65}`}
                      value={custForm.cowRate}
                      onChange={(e) => setCustForm({ ...custForm, cowRate: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-sm font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-indigo-700 mb-1">
                      Buffalo Milk (₹/L)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      placeholder={`₹${dashboard?.settings?.rates?.buffalo ?? 75}`}
                      value={custForm.buffaloRate}
                      onChange={(e) => setCustForm({ ...custForm, buffaloRate: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-sm font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-amber-700 mb-1">
                      Cow Ghee (₹/kg)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      placeholder={`₹${dashboard?.settings?.rates?.cowGhee ?? 1000}`}
                      value={custForm.cowGheeRate}
                      onChange={(e) => setCustForm({ ...custForm, cowGheeRate: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-sm font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-orange-700 mb-1">
                      Buffalo Ghee (₹/kg)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      placeholder={`₹${dashboard?.settings?.rates?.buffaloGhee ?? 900}`}
                      value={custForm.buffaloGheeRate}
                      onChange={(e) => setCustForm({ ...custForm, buffaloGheeRate: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-sm font-semibold"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-slate-400">
                  Default rates are pre-filled. Change only what differs for this customer.
                </p>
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 animate-backdrop">
          <form
            onSubmit={submitPayment}
            className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-2xl animate-modal"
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
