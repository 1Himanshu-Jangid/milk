import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';
import { round2 } from '../utils/format';

const DEFAULT_SETTINGS = {
  dairyName: 'My Milk Business',
  upiId: '',
  backupEmail: '',
  rates: {
    cow: 65,
    buffalo: 75,
    cowGhee: 1000,
    buffaloGhee: 900,
  },
};

const VALID_PRIMARY_PRODUCTS = ['cow', 'buffalo', 'cowGhee', 'buffaloGhee', 'ghee'];

function userDocRef(uid) {
  return doc(db, 'users', uid);
}

function customersCol(uid) {
  return collection(db, 'users', uid, 'customers');
}

function entriesCol(uid) {
  return collection(db, 'users', uid, 'entries');
}

function paymentsCol(uid) {
  return collection(db, 'users', uid, 'payments');
}

function pickRate(rawValue, fallback) {
  if (rawValue !== '' && rawValue !== null && rawValue !== undefined) {
    const num = Number(rawValue);
    if (Number.isFinite(num) && num >= 0) return num;
  }
  return Number(fallback);
}

/**
 * Normalizes settings rates and migrates legacy single `ghee` rate into Cow/Buffalo Ghee.
 */
export function normalizeSettingsRates(rawRates, fallbackRates = DEFAULT_SETTINGS.rates) {
  const src = rawRates && typeof rawRates === 'object' ? rawRates : {};
  const fb = fallbackRates && typeof fallbackRates === 'object' ? fallbackRates : DEFAULT_SETTINGS.rates;
  const legacyGhee = src.ghee ?? fb.ghee;
  return {
    cow: pickRate(src.cow, fb.cow ?? DEFAULT_SETTINGS.rates.cow),
    buffalo: pickRate(src.buffalo, fb.buffalo ?? DEFAULT_SETTINGS.rates.buffalo),
    cowGhee: pickRate(src.cowGhee ?? legacyGhee, fb.cowGhee ?? DEFAULT_SETTINGS.rates.cowGhee),
    buffaloGhee: pickRate(src.buffaloGhee ?? legacyGhee, fb.buffaloGhee ?? DEFAULT_SETTINGS.rates.buffaloGhee),
  };
}

/**
 * Extracts milk & Cow/Buffalo Ghee quantities, mapping legacy `gheeGrams` entries cleanly.
 */
export function resolveEntryQuantities(entry, customer) {
  const cowLiters = Math.max(0, Number(entry?.cowLiters || 0));
  const buffaloLiters = Math.max(0, Number(entry?.buffaloLiters || 0));
  const hasSplitGhee =
    entry?.cowGheeGrams !== undefined || entry?.buffaloGheeGrams !== undefined;

  let cowGheeGrams = 0;
  let buffaloGheeGrams = 0;
  if (hasSplitGhee) {
    cowGheeGrams = Math.max(0, Math.round(Number(entry?.cowGheeGrams || 0)));
    buffaloGheeGrams = Math.max(0, Math.round(Number(entry?.buffaloGheeGrams || 0)));
  } else {
    const legacy = Math.max(0, Math.round(Number(entry?.gheeGrams || 0)));
    if (legacy > 0) {
      if (customer?.primaryProduct === 'cow' || customer?.primaryProduct === 'cowGhee') {
        cowGheeGrams = legacy;
      } else {
        buffaloGheeGrams = legacy;
      }
    }
  }

  return {
    cowLiters,
    buffaloLiters,
    cowGheeGrams,
    buffaloGheeGrams,
  };
}

function normalizeCustomRates(customRates) {
  const out = {};
  if (!customRates || typeof customRates !== 'object') return out;
  for (const key of ['cow', 'buffalo', 'cowGhee', 'buffaloGhee', 'ghee']) {
    const raw = customRates[key];
    if (raw !== '' && raw !== null && raw !== undefined) {
      const num = Number(raw);
      if (Number.isFinite(num) && num >= 0) {
        out[key] = num;
      }
    }
  }
  return out;
}

export function getEffectiveRates(customer, settings) {
  const cr = customer?.customRates || {};
  const base = normalizeSettingsRates(settings?.rates);
  return {
    cow: pickRate(cr.cow, base.cow),
    buffalo: pickRate(cr.buffalo, base.buffalo),
    cowGhee: pickRate(cr.cowGhee ?? cr.ghee, base.cowGhee),
    buffaloGhee: pickRate(cr.buffaloGhee ?? cr.ghee, base.buffaloGhee),
  };
}

export function computeMonthlySummaryFromLists(customer, settings, entriesList, paymentsList, monthStr) {
  const rates = getEffectiveRates(customer, settings);
  let cowLiters = 0;
  let buffaloLiters = 0;
  let cowGheeGrams = 0;
  let buffaloGheeGrams = 0;
  let activeDays = 0;
  const dailyEntries = [];

  for (const entry of entriesList) {
    if (entry.customerId !== customer.id) continue;
    if (!entry.date?.startsWith(monthStr)) continue;

    const { cowLiters: c, buffaloLiters: b, cowGheeGrams: cg, buffaloGheeGrams: bg } =
      resolveEntryQuantities(entry, customer);
    if (c <= 0 && b <= 0 && cg <= 0 && bg <= 0) continue;

    cowLiters = round2(cowLiters + c);
    buffaloLiters = round2(buffaloLiters + b);
    cowGheeGrams += cg;
    buffaloGheeGrams += bg;
    activeDays += 1;

    const dayAmount = round2(
      c * rates.cow +
        b * rates.buffalo +
        (cg / 1000) * rates.cowGhee +
        (bg / 1000) * rates.buffaloGhee
    );
    dailyEntries.push({
      ...entry,
      cowLiters: c,
      buffaloLiters: b,
      cowGheeGrams: cg,
      buffaloGheeGrams: bg,
      gheeGrams: cg + bg,
      dayAmount,
    });
  }

  dailyEntries.sort((a, b) => a.date.localeCompare(b.date));

  const cowAmount = round2(cowLiters * rates.cow);
  const buffaloAmount = round2(buffaloLiters * rates.buffalo);
  const cowGheeAmount = round2((cowGheeGrams / 1000) * rates.cowGhee);
  const buffaloGheeAmount = round2((buffaloGheeGrams / 1000) * rates.buffaloGhee);
  const gheeGrams = cowGheeGrams + buffaloGheeGrams;
  const gheeAmount = round2(cowGheeAmount + buffaloGheeAmount);
  const totalBill = round2(cowAmount + buffaloAmount + gheeAmount);

  const monthPayments = paymentsList.filter(
    (p) => p.customerId === customer.id && p.month === monthStr
  );
  const totalPaid = round2(
    monthPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0)
  );
  const balanceDue = round2(totalBill - totalPaid);

  return {
    customer,
    month: monthStr,
    rates,
    activeDays,
    cowLiters,
    buffaloLiters,
    cowGheeGrams,
    buffaloGheeGrams,
    gheeGrams,
    cowAmount,
    buffaloAmount,
    cowGheeAmount,
    buffaloGheeAmount,
    gheeAmount,
    totalBill,
    totalPaid,
    balanceDue,
    payments: monthPayments,
    dailyEntries,
  };
}

export async function getOrInitSettings(user) {
  const ref = userDocRef(user.uid);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    const data = snap.data();
    return {
      ...DEFAULT_SETTINGS,
      ...data,
      rates: normalizeSettingsRates(data.rates),
      backupEmail: data.backupEmail || user.email || '',
    };
  }
  const initial = {
    ...DEFAULT_SETTINGS,
    backupEmail: user.email || '',
    email: user.email || '',
    createdAt: new Date().toISOString(),
  };
  await setDoc(ref, initial);
  return initial;
}

export async function saveSettingsToCloud(uid, updates) {
  const ref = userDocRef(uid);
  const snap = await getDoc(ref);
  const current = snap.exists() ? snap.data() : DEFAULT_SETTINGS;
  const base = normalizeSettingsRates(current?.rates);
  const { ghee: _legacyGhee, ...cleanCurrentRates } = current?.rates || {};
  const next = {
    ...DEFAULT_SETTINGS,
    ...current,
    ...updates,
    rates: normalizeSettingsRates(
      { ...cleanCurrentRates, ...(updates?.rates || {}) },
      base
    ),
    updatedAt: new Date().toISOString(),
  };
  await setDoc(ref, next, { merge: true });
  return next;
}

export async function loadDashboardFromCloud(user, monthStr, dateStr) {
  const [settings, custSnap, entriesSnap, paySnap] = await Promise.all([
    getOrInitSettings(user),
    getDocs(customersCol(user.uid)),
    getDocs(query(entriesCol(user.uid), where('month', '==', monthStr))),
    getDocs(query(paymentsCol(user.uid), where('month', '==', monthStr))),
  ]);

  const rawCustomers = custSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  const entriesList = entriesSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const paymentsList = paySnap.docs.map((d) => ({ id: d.id, ...d.data() }));

  const entryByKey = {};
  for (const e of entriesList) {
    entryByKey[`${e.customerId}_${e.date}`] = e;
  }

  const customers = rawCustomers.map((cust) => {
    const summary = computeMonthlySummaryFromLists(
      cust,
      settings,
      entriesList,
      paymentsList,
      monthStr
    );
    const rawDayEntry = entryByKey[`${cust.id}_${dateStr}`] || null;
    const dayEntry = rawDayEntry
      ? {
          ...rawDayEntry,
          ...resolveEntryQuantities(rawDayEntry, cust),
        }
      : null;
    return {
      ...summary,
      dayEntry,
    };
  });

  return {
    settings,
    month: monthStr,
    date: dateStr,
    customers,
  };
}

export async function loadCustomerMonthFromCloud(user, customerId, monthStr) {
  // Query by single field (customerId) so Firestore never requires a manual composite index
  const [settings, custSnap, entriesSnap, paySnap] = await Promise.all([
    getOrInitSettings(user),
    getDoc(doc(db, 'users', user.uid, 'customers', customerId)),
    getDocs(query(entriesCol(user.uid), where('customerId', '==', customerId))),
    getDocs(query(paymentsCol(user.uid), where('customerId', '==', customerId))),
  ]);

  if (!custSnap.exists()) {
    throw new Error('Customer not found');
  }

  const customer = { id: custSnap.id, ...custSnap.data() };
  const entriesList = entriesSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const paymentsList = paySnap.docs.map((d) => ({ id: d.id, ...d.data() }));

  return computeMonthlySummaryFromLists(
    customer,
    settings,
    entriesList,
    paymentsList,
    monthStr
  );
}

export async function addCustomerToCloud(uid, { name, phone, primaryProduct, customRates }) {
  const id = `c${Date.now()}`;
  const customer = {
    id,
    name: String(name || '').trim(),
    phone: String(phone || '').replace(/\D/g, '').slice(-10),
    primaryProduct: VALID_PRIMARY_PRODUCTS.includes(primaryProduct)
      ? primaryProduct
      : 'cow',
    customRates: normalizeCustomRates(customRates),
    createdAt: new Date().toISOString(),
  };
  await setDoc(doc(db, 'users', uid, 'customers', id), customer);
  return customer;
}

export async function updateCustomerInCloud(uid, id, { name, phone, primaryProduct, customRates }) {
  const ref = doc(db, 'users', uid, 'customers', id);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Customer not found');
  const existing = snap.data();
  const updated = {
    ...existing,
    name: name !== undefined ? String(name).trim() || existing.name : existing.name,
    phone: phone !== undefined ? String(phone).replace(/\D/g, '').slice(-10) : existing.phone,
    primaryProduct: VALID_PRIMARY_PRODUCTS.includes(primaryProduct)
      ? primaryProduct
      : existing.primaryProduct,
    customRates: customRates !== undefined ? normalizeCustomRates(customRates) : (existing.customRates || {}),
    updatedAt: new Date().toISOString(),
  };
  await setDoc(ref, updated);
  return { id, ...updated };
}

export async function deleteCustomerFromCloud(uid, id) {
  const [entriesSnap, paySnap] = await Promise.all([
    getDocs(query(entriesCol(uid), where('customerId', '==', id))),
    getDocs(query(paymentsCol(uid), where('customerId', '==', id))),
  ]);

  const refs = [
    doc(db, 'users', uid, 'customers', id),
    ...entriesSnap.docs.map((d) => d.ref),
    ...paySnap.docs.map((d) => d.ref),
  ];

  // Firestore writeBatch limit is 500 operations per batch
  for (let i = 0; i < refs.length; i += 450) {
    const batch = writeBatch(db);
    for (const ref of refs.slice(i, i + 450)) {
      batch.delete(ref);
    }
    await batch.commit();
  }
}

export async function saveEntryToCloud(
  uid,
  {
    customerId,
    date,
    cowLiters = 0,
    buffaloLiters = 0,
    cowGheeGrams = 0,
    buffaloGheeGrams = 0,
    note = '',
  }
) {
  const key = `${customerId}_${date}`;
  const ref = doc(db, 'users', uid, 'entries', key);

  const c = Math.max(0, round2(cowLiters));
  const b = Math.max(0, round2(buffaloLiters));
  const cg = Math.max(0, Math.round(Number(cowGheeGrams || 0)));
  const bg = Math.max(0, Math.round(Number(buffaloGheeGrams || 0)));

  if (c === 0 && b === 0 && cg === 0 && bg === 0) {
    await deleteDoc(ref);
    return { ok: true, deleted: true, entry: null };
  }

  const entry = {
    id: key,
    customerId,
    date,
    month: date.slice(0, 7),
    cowLiters: c,
    buffaloLiters: b,
    cowGheeGrams: cg,
    buffaloGheeGrams: bg,
    gheeGrams: cg + bg,
    note: String(note || '').trim().slice(0, 140),
    updatedAt: new Date().toISOString(),
  };

  await setDoc(ref, entry);
  return { ok: true, entry };
}

export async function addPaymentToCloud(
  uid,
  { customerId, month, amount, method = 'Cash', date, note = '' }
) {
  const id = `pay_${Date.now()}`;
  const payment = {
    id,
    customerId,
    month,
    amount: round2(amount),
    method,
    date,
    note: String(note || '').trim(),
    createdAt: new Date().toISOString(),
  };
  await setDoc(doc(db, 'users', uid, 'payments', id), payment);
  return payment;
}

export async function exportAllCloudData(user) {
  const [settings, custSnap, entriesSnap, paySnap] = await Promise.all([
    getOrInitSettings(user),
    getDocs(customersCol(user.uid)),
    getDocs(entriesCol(user.uid)),
    getDocs(paymentsCol(user.uid)),
  ]);

  const customers = custSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const entries = {};
  entriesSnap.forEach((d) => {
    entries[d.id] = { id: d.id, ...d.data() };
  });
  const payments = paySnap.docs.map((d) => ({ id: d.id, ...d.data() }));

  return { settings, customers, entries, payments };
}

export async function importAllCloudData(uid, payload) {
  if (
    !payload ||
    typeof payload !== 'object' ||
    !Array.isArray(payload.customers) ||
    typeof payload.entries !== 'object'
  ) {
    throw new Error('Invalid backup file format');
  }

  if (payload.settings) {
    await saveSettingsToCloud(uid, payload.settings);
  }

  const ops = [];
  for (const c of payload.customers) {
    const id = c.id || `c${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    ops.push({
      ref: doc(db, 'users', uid, 'customers', id),
      data: { ...c, id },
    });
  }

  for (const e of Object.values(payload.entries || {})) {
    if (!e?.customerId || !e?.date) continue;
    const id = `${e.customerId}_${e.date}`;
    ops.push({
      ref: doc(db, 'users', uid, 'entries', id),
      data: { ...e, id, month: e.month || e.date.slice(0, 7) },
    });
  }

  for (const p of payload.payments || []) {
    const id = p.id || `pay_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    ops.push({
      ref: doc(db, 'users', uid, 'payments', id),
      data: { ...p, id },
    });
  }

  // Firestore batches allow up to 500 writes per batch
  for (let i = 0; i < ops.length; i += 450) {
    const batch = writeBatch(db);
    for (const op of ops.slice(i, i + 450)) {
      batch.set(op.ref, op.data, { merge: true });
    }
    await batch.commit();
  }

  return {
    customerCount: payload.customers.length,
    entryCount: Object.keys(payload.entries || {}).length,
  };
}
