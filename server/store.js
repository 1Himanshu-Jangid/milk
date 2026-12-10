import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : process.env.VERCEL
  ? '/tmp/milk-khata-data'
  : path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');

const REDIS_URL =
  process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
const REDIS_TOKEN =
  process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
const REDIS_KEY = 'milk_khata_db_v2';
const GOOGLE_SCRIPT_URL = process.env.GOOGLE_SCRIPT_URL || '';

export function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

export function getStorageInfo() {
  if (GOOGLE_SCRIPT_URL) {
    return {
      mode: 'google-sheets',
      persistent: true,
      gmailConfigured: Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD),
    };
  }
  if (REDIS_URL && REDIS_TOKEN) {
    return {
      mode: 'upstash-redis',
      persistent: true,
      gmailConfigured: Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD),
    };
  }
  if (process.env.VERCEL) {
    return {
      mode: 'vercel-tmp',
      persistent: false,
      gmailConfigured: Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD),
    };
  }
  return {
    mode: 'local-disk',
    persistent: true,
    gmailConfigured: Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD),
  };
}

function createCleanData() {
  return {
    settings: {
      dairyName: 'My Milk Business',
      ownerPhone: '',
      upiId: '',
      backupEmail: '',
      ownerPin: '1234',
      rates: {
        cow: 65,
        buffalo: 75,
        ghee: 900,
      },
    },
    customers: [],
    entries: {},
    payments: [],
  };
}

async function redisCommand(pathSuffix, method = 'GET', body = undefined) {
  const base = REDIS_URL.replace(/\/+$/, '');
  const res = await fetch(`${base}${pathSuffix}`, {
    method,
    headers: {
      Authorization: `Bearer ${REDIS_TOKEN}`,
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body !== undefined ? { body } : {}),
  });
  if (!res.ok) {
    throw new Error(`Redis REST error ${res.status}`);
  }
  return res.json();
}

function ensureLocalDb() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_PATH)) {
    const clean = createCleanData();
    fs.writeFileSync(DB_PATH, JSON.stringify(clean, null, 2), 'utf-8');
  }
}

export async function readDb() {
  if (GOOGLE_SCRIPT_URL) {
    const res = await fetch(GOOGLE_SCRIPT_URL, { redirect: 'follow' });
    if (!res.ok) {
      throw new Error(`Google Script GET error ${res.status}`);
    }
    const json = await res.json();
    if (json?.data && json.data.settings) {
      return json.data;
    }
    const clean = createCleanData();
    await writeDb(clean);
    return clean;
  }

  if (REDIS_URL && REDIS_TOKEN) {
    const data = await redisCommand(`/get/${REDIS_KEY}`, 'GET');
    if (data?.result) {
      return JSON.parse(data.result);
    }
    const clean = createCleanData();
    await writeDb(clean);
    return clean;
  }

  ensureLocalDb();
  const raw = fs.readFileSync(DB_PATH, 'utf-8');
  return JSON.parse(raw);
}

export async function writeDb(db) {
  if (GOOGLE_SCRIPT_URL) {
    const res = await fetch(GOOGLE_SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(db),
      redirect: 'follow',
    });
    if (!res.ok) {
      throw new Error(`Google Script POST error ${res.status}`);
    }
    return;
  }

  if (REDIS_URL && REDIS_TOKEN) {
    await redisCommand(`/set/${REDIS_KEY}`, 'POST', JSON.stringify(db));
    return;
  }

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpPath, DB_PATH);
}

export async function importDb(payload) {
  if (
    !payload ||
    typeof payload !== 'object' ||
    !Array.isArray(payload.customers) ||
    typeof payload.entries !== 'object'
  ) {
    throw new Error('Invalid backup file format');
  }
  const defaults = createCleanData();
  const normalized = {
    settings: {
      ...defaults.settings,
      ...(payload.settings || {}),
      rates: {
        ...defaults.settings.rates,
        ...(payload.settings?.rates || {}),
      },
    },
    customers: payload.customers,
    entries: payload.entries || {},
    payments: Array.isArray(payload.payments) ? payload.payments : [],
  };
  await writeDb(normalized);
  return normalized;
}

export async function clearAllData() {
  const current = await readDb();
  const clean = {
    ...createCleanData(),
    settings: current.settings || createCleanData().settings,
  };
  await writeDb(clean);
  return clean;
}

export function getEffectiveRates(customer, settings) {
  return {
    cow: Number(customer?.customRates?.cow ?? settings.rates.cow),
    buffalo: Number(customer?.customRates?.buffalo ?? settings.rates.buffalo),
    ghee: Number(customer?.customRates?.ghee ?? settings.rates.ghee),
  };
}

export function computeMonthlySummary(db, customerId, monthStr) {
  const customer = db.customers.find((c) => c.id === customerId);
  if (!customer) return null;

  const rates = getEffectiveRates(customer, db.settings);
  let cowLiters = 0;
  let buffaloLiters = 0;
  let gheeGrams = 0;
  let activeDays = 0;
  const dailyEntries = [];

  for (const entry of Object.values(db.entries)) {
    if (entry.customerId !== customerId) continue;
    if (!entry.date.startsWith(monthStr)) continue;

    const c = Number(entry.cowLiters || 0);
    const b = Number(entry.buffaloLiters || 0);
    const g = Number(entry.gheeGrams || 0);
    if (c <= 0 && b <= 0 && g <= 0) continue;

    cowLiters = round2(cowLiters + c);
    buffaloLiters = round2(buffaloLiters + b);
    gheeGrams += g;
    activeDays += 1;

    const dayAmount = round2(
      c * rates.cow + b * rates.buffalo + (g / 1000) * rates.ghee
    );

    dailyEntries.push({
      ...entry,
      dayAmount,
    });
  }

  dailyEntries.sort((a, b) => a.date.localeCompare(b.date));

  const cowAmount = round2(cowLiters * rates.cow);
  const buffaloAmount = round2(buffaloLiters * rates.buffalo);
  const gheeAmount = round2((gheeGrams / 1000) * rates.ghee);
  const totalBill = round2(cowAmount + buffaloAmount + gheeAmount);

  const monthPayments = db.payments.filter(
    (p) => p.customerId === customerId && p.month === monthStr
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
    gheeGrams,
    cowAmount,
    buffaloAmount,
    gheeAmount,
    totalBill,
    totalPaid,
    balanceDue,
    payments: monthPayments,
    dailyEntries,
  };
}
