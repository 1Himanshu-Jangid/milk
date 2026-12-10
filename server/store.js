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
const REDIS_KEY = 'milk_khata_db_v1';

export function getStorageInfo() {
  if (REDIS_URL && REDIS_TOKEN) {
    return { mode: 'upstash-redis', persistent: true };
  }
  if (process.env.VERCEL) {
    return { mode: 'vercel-tmp', persistent: false };
  }
  return { mode: 'local-disk', persistent: true };
}

export function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function makeToken(name, idx) {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 8);
  const code = 1000 + ((idx * 317) % 8999);
  return `${slug}-${code}`;
}

function createSeedData() {
  const settings = {
    dairyName: 'Shree Krishna Dairy',
    ownerPhone: '9876543210',
    upiId: 'shreekrishnadairy@upi',
    ownerPin: '1234',
    rates: {
      cow: 65,
      buffalo: 75,
      ghee: 900,
    },
  };

  const cowNames = [
    'Ramesh Sharma',
    'Sunita Verma',
    'Anil Patel',
    'Kavita Joshi',
    'Manoj Gupta',
    'Priya Nair',
    'Rajesh Tiwari',
    'Meena Kulkarni',
    'Suresh Yadav',
    'Pooja Mehta',
    'Deepak Chauhan',
    'Neha Singh',
    'Vikas Agarwal',
    'Rekha Mishra',
    'Ashok Saxena',
  ];

  const buffaloNames = [
    'Mahesh Choudhary',
    'Geeta Deshmukh',
    'Harish Bansal',
    'Lata Pandey',
    'Prakash Dubey',
    'Sarita Rathore',
    'Nitin Jain',
    'Kiran Solanki',
    'Dinesh Goyal',
    'Asha Malhotra',
  ];

  const gheeNames = [
    'Vikram Sethi',
    'Nandini Kapoor',
    'Kamlesh Trivedi',
  ];

  const customers = [];
  let idx = 1;

  for (const name of cowNames) {
    customers.push({
      id: `c${idx}`,
      token: makeToken(name, idx),
      name,
      phone: `98${String(10000000 + idx * 123457).slice(0, 8)}`,
      primaryProduct: 'cow',
      customRates: {},
      active: true,
    });
    idx++;
  }

  for (const name of buffaloNames) {
    customers.push({
      id: `c${idx}`,
      token: makeToken(name, idx),
      name,
      phone: `97${String(10000000 + idx * 234561).slice(0, 8)}`,
      primaryProduct: 'buffalo',
      customRates: {},
      active: true,
    });
    idx++;
  }

  for (const name of gheeNames) {
    customers.push({
      id: `c${idx}`,
      token: makeToken(name, idx),
      name,
      phone: `96${String(10000000 + idx * 345671).slice(0, 8)}`,
      primaryProduct: 'ghee',
      customRates: {},
      active: true,
    });
    idx++;
  }

  // Generate realistic December 2026 entries up to current date (2026-12-10)
  // Notice: some customers intentionally skip 2-3 days -> left EMPTY (0) per user rule!
  const entries = {};
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const maxDay = Math.min(today.getDate(), 28);

  const fmtDate = (d) => `${year}-${month}-${String(d).padStart(2, '0')}`;

  customers.forEach((cust, cIdx) => {
    for (let d = 1; d <= maxDay; d++) {
      const dateStr = fmtDate(d);
      const isToday = d === maxDay;

      // Skip 2-3 days realistically for some customers to demonstrate 0-by-default
      if (cust.primaryProduct === 'cow') {
        if (cIdx === 0 && (d === 4 || d === 5 || d === 6)) continue; // Ramesh skipped 3 days!
        if (cIdx === 2 && (d === 2 || d === 3)) continue;
        if (cIdx % 4 === 1 && d === 7) continue;

        const qtyOptions = [0.5, 1, 1.5, 2];
        const qty = qtyOptions[cIdx % qtyOptions.length];
        const addGhee = cIdx === 0 && d === 8 ? 500 : cIdx === 3 && d === 5 ? 250 : 0;

        // Leave a couple of today's entries as logged by customer pending owner confirm
        const customerLogged = isToday && (cIdx === 0 || cIdx === 1 || cIdx === 4);

        entries[`${cust.id}_${dateStr}`] = {
          id: `${cust.id}_${dateStr}`,
          customerId: cust.id,
          date: dateStr,
          cowLiters: qty,
          buffaloLiters: 0,
          gheeGrams: addGhee,
          note: addGhee ? 'Took ghee jar' : '',
          loggedBy: customerLogged ? 'customer' : 'owner',
          status: customerLogged ? 'pending' : 'confirmed',
          updatedAt: new Date().toISOString(),
        };
      } else if (cust.primaryProduct === 'buffalo') {
        if (cIdx === 16 && (d === 3 || d === 4)) continue;
        if (cIdx === 18 && d >= 6 && d <= 8) continue;

        const qty = cIdx % 2 === 0 ? 1 : 1.5;
        const customerLogged = isToday && cIdx === 15;

        entries[`${cust.id}_${dateStr}`] = {
          id: `${cust.id}_${dateStr}`,
          customerId: cust.id,
          date: dateStr,
          cowLiters: 0,
          buffaloLiters: qty,
          gheeGrams: cIdx === 15 && d === 6 ? 500 : 0,
          note: '',
          loggedBy: customerLogged ? 'customer' : 'owner',
          status: customerLogged ? 'pending' : 'confirmed',
          updatedAt: new Date().toISOString(),
        };
      } else {
        // Ghee-only customers buy on occasional dates only; most days are empty (0)
        const gheeDays =
          cIdx === 25 ? [2, maxDay] : cIdx === 26 ? [4, 9] : [1, 7];
        if (gheeDays.includes(d)) {
          const grams = d === maxDay ? 500 : 1000;
          const customerLogged = isToday && cIdx === 25;
          entries[`${cust.id}_${dateStr}`] = {
            id: `${cust.id}_${dateStr}`,
            customerId: cust.id,
            date: dateStr,
            cowLiters: 0,
            buffaloLiters: 0,
            gheeGrams: grams,
            note: 'Pure Desi Ghee',
            loggedBy: customerLogged ? 'customer' : 'owner',
            status: customerLogged ? 'pending' : 'confirmed',
            updatedAt: new Date().toISOString(),
          };
        }
      }
    }
  });

  const payments = [
    {
      id: 'p1',
      customerId: 'c1',
      month: `${year}-${month}`,
      amount: 500,
      method: 'UPI',
      date: fmtDate(Math.max(1, maxDay - 2)),
      note: 'Advance payment',
    },
    {
      id: 'p2',
      customerId: 'c16',
      month: `${year}-${month}`,
      amount: 700,
      method: 'Cash',
      date: fmtDate(Math.max(1, maxDay - 1)),
      note: 'Mid-month cash',
    },
  ];

  return { settings, customers, entries, payments };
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
    const seed = createSeedData();
    fs.writeFileSync(DB_PATH, JSON.stringify(seed, null, 2), 'utf-8');
  }
}

export async function readDb() {
  if (REDIS_URL && REDIS_TOKEN) {
    const data = await redisCommand(`/get/${REDIS_KEY}`, 'GET');
    if (data?.result) {
      return JSON.parse(data.result);
    }
    const seed = createSeedData();
    await writeDb(seed);
    return seed;
  }

  ensureLocalDb();
  const raw = fs.readFileSync(DB_PATH, 'utf-8');
  return JSON.parse(raw);
}

export async function writeDb(db) {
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

export async function resetToDemo() {
  const seed = createSeedData();
  await writeDb(seed);
  return seed;
}

export async function clearAllEntriesAndCustomers() {
  const current = await readDb();
  const clean = {
    settings: current.settings,
    customers: [],
    entries: {},
    payments: [],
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
  let pendingCount = 0;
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
    if (entry.status === 'pending') pendingCount += 1;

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
    pendingCount,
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
