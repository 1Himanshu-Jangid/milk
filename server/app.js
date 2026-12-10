import express from 'express';
import {
  clearAllEntriesAndCustomers,
  computeMonthlySummary,
  getStorageInfo,
  readDb,
  resetToDemo,
  round2,
  writeDb,
} from './store.js';

const app = express();
app.use(express.json());

const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

function getCurrentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function getCurrentDate() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function makeUniqueToken(name, existingTokens) {
  const slug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '')
      .slice(0, 8) || 'cust';
  let token = '';
  do {
    const num = Math.floor(1000 + Math.random() * 9000);
    token = `${slug}-${num}`;
  } while (existingTokens.has(token));
  return token;
}

// Public info for landing/portal screen (demo shortcuts + dairy branding)
app.get(
  '/api/public/info',
  asyncHandler(async (req, res) => {
    const db = await readDb();
    res.json({
      dairyName: db.settings.dairyName,
      rates: db.settings.rates,
      storage: getStorageInfo(),
      customerCount: db.customers.filter((c) => c.active !== false).length,
      sampleCustomers: db.customers.slice(0, 28).map((c) => ({
        id: c.id,
        name: c.name,
        token: c.token,
        primaryProduct: c.primaryProduct,
      })),
    });
  })
);

// Verify Owner PIN
app.post(
  '/api/owner/verify',
  asyncHandler(async (req, res) => {
    const db = await readDb();
    const { pin } = req.body || {};
    if (String(pin || '') === String(db.settings.ownerPin || '1234')) {
      return res.json({ ok: true });
    }
    return res.status(401).json({ ok: false, error: 'Incorrect Owner PIN' });
  })
);

// Owner dashboard data
app.get(
  '/api/owner/dashboard',
  asyncHandler(async (req, res) => {
    const db = await readDb();
    const month = String(req.query.month || getCurrentMonth());
    const date = String(req.query.date || getCurrentDate());

    const summaries = db.customers.map((cust) => {
      const summary = computeMonthlySummary(db, cust.id, month);
      const dayEntry = db.entries[`${cust.id}_${date}`] || null;
      return {
        ...summary,
        dayEntry,
      };
    });

    const pendingEntries = Object.values(db.entries)
      .filter((e) => e.status === 'pending')
      .map((e) => {
        const cust = db.customers.find((c) => c.id === e.customerId);
        return {
          ...e,
          customerName: cust?.name || 'Unknown',
          customerPhone: cust?.phone || '',
          primaryProduct: cust?.primaryProduct || 'cow',
        };
      })
      .sort((a, b) => b.date.localeCompare(a.date));

    res.json({
      storage: getStorageInfo(),
      settings: {
        dairyName: db.settings.dairyName,
        ownerPhone: db.settings.ownerPhone,
        upiId: db.settings.upiId,
        rates: db.settings.rates,
      },
      month,
      date,
      customers: summaries,
      pendingEntries,
    });
  })
);

// Update dairy settings & rates
app.put(
  '/api/owner/settings',
  asyncHandler(async (req, res) => {
    const db = await readDb();
    const { dairyName, ownerPhone, upiId, ownerPin, rates } = req.body || {};

    if (dairyName !== undefined) {
      db.settings.dairyName = String(dairyName).trim() || db.settings.dairyName;
    }
    if (ownerPhone !== undefined) db.settings.ownerPhone = String(ownerPhone).trim();
    if (upiId !== undefined) db.settings.upiId = String(upiId).trim();
    if (ownerPin !== undefined && String(ownerPin).trim().length >= 4) {
      db.settings.ownerPin = String(ownerPin).trim();
    }
    if (rates) {
      db.settings.rates = {
        cow: Math.max(0, Number(rates.cow ?? db.settings.rates.cow)),
        buffalo: Math.max(0, Number(rates.buffalo ?? db.settings.rates.buffalo)),
        ghee: Math.max(0, Number(rates.ghee ?? db.settings.rates.ghee)),
      };
    }

    await writeDb(db);
    res.json({ ok: true, settings: db.settings });
  })
);

// Add customer
app.post(
  '/api/owner/customers',
  asyncHandler(async (req, res) => {
    const db = await readDb();
    const { name, phone, primaryProduct, customRates } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Customer name is required' });
    }

    const existingTokens = new Set(db.customers.map((c) => c.token));
    const id = `c${Date.now()}`;
    const newCustomer = {
      id,
      token: makeUniqueToken(String(name), existingTokens),
      name: String(name).trim(),
      phone: String(phone || '').replace(/\D/g, '').slice(-10),
      primaryProduct: ['cow', 'buffalo', 'ghee'].includes(primaryProduct)
        ? primaryProduct
        : 'cow',
      customRates: customRates || {},
      active: true,
    };

    db.customers.unshift(newCustomer);
    await writeDb(db);
    res.json({ ok: true, customer: newCustomer });
  })
);

// Update customer
app.put(
  '/api/owner/customers/:id',
  asyncHandler(async (req, res) => {
    const db = await readDb();
    const idx = db.customers.findIndex((c) => c.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Customer not found' });

    const { name, phone, primaryProduct, customRates, active } = req.body || {};
    const existing = db.customers[idx];

    db.customers[idx] = {
      ...existing,
      name: name !== undefined ? String(name).trim() || existing.name : existing.name,
      phone: phone !== undefined ? String(phone).replace(/\D/g, '').slice(-10) : existing.phone,
      primaryProduct: ['cow', 'buffalo', 'ghee'].includes(primaryProduct)
        ? primaryProduct
        : existing.primaryProduct,
      customRates: customRates !== undefined ? customRates : existing.customRates,
      active: active !== undefined ? Boolean(active) : existing.active,
    };

    await writeDb(db);
    res.json({ ok: true, customer: db.customers[idx] });
  })
);

// Delete customer
app.delete(
  '/api/owner/customers/:id',
  asyncHandler(async (req, res) => {
    const db = await readDb();
    const id = req.params.id;
    db.customers = db.customers.filter((c) => c.id !== id);
    for (const key of Object.keys(db.entries)) {
      if (db.entries[key].customerId === id) {
        delete db.entries[key];
      }
    }
    db.payments = db.payments.filter((p) => p.customerId !== id);
    await writeDb(db);
    res.json({ ok: true });
  })
);

// Create or update daily entry (Milk & Ghee)
// Zero-by-default rule: if cowLiters, buffaloLiters, and gheeGrams are all 0, delete the entry!
app.post(
  '/api/entries',
  asyncHandler(async (req, res) => {
    const db = await readDb();
    const {
      customerId,
      token,
      date,
      cowLiters = 0,
      buffaloLiters = 0,
      gheeGrams = 0,
      note = '',
      actor = 'owner',
    } = req.body || {};

    let customer = null;
    if (customerId) {
      customer = db.customers.find((c) => c.id === customerId);
    } else if (token) {
      customer = db.customers.find((c) => c.token === token);
    }

    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({ error: 'Valid date (YYYY-MM-DD) is required' });
    }

    const key = `${customer.id}_${date}`;
    const existing = db.entries[key];

    if (actor === 'customer' && existing && existing.status === 'confirmed') {
      return res.status(403).json({
        error:
          'This date is already confirmed by the dairy. Please contact the owner if you need a correction.',
      });
    }

    const c = Math.max(0, round2(cowLiters));
    const b = Math.max(0, round2(buffaloLiters));
    const g = Math.max(0, Math.round(Number(gheeGrams || 0)));

    if (c === 0 && b === 0 && g === 0) {
      delete db.entries[key];
      await writeDb(db);
      return res.json({ ok: true, deleted: true, entry: null });
    }

    const entry = {
      id: key,
      customerId: customer.id,
      date,
      cowLiters: c,
      buffaloLiters: b,
      gheeGrams: g,
      note: String(note || '').trim().slice(0, 140),
      loggedBy: actor === 'customer' ? 'customer' : 'owner',
      status: actor === 'customer' ? 'pending' : 'confirmed',
      updatedAt: new Date().toISOString(),
    };

    db.entries[key] = entry;
    await writeDb(db);
    res.json({ ok: true, entry });
  })
);

// Confirm customer-logged entries
app.post(
  '/api/entries/confirm',
  asyncHandler(async (req, res) => {
    const db = await readDb();
    const { entryId, all } = req.body || {};

    let confirmedCount = 0;
    if (all) {
      for (const key of Object.keys(db.entries)) {
        if (db.entries[key].status === 'pending') {
          db.entries[key].status = 'confirmed';
          db.entries[key].updatedAt = new Date().toISOString();
          confirmedCount++;
        }
      }
    } else if (entryId && db.entries[entryId]) {
      db.entries[entryId].status = 'confirmed';
      db.entries[entryId].updatedAt = new Date().toISOString();
      confirmedCount = 1;
    }

    await writeDb(db);
    res.json({ ok: true, confirmedCount });
  })
);

// Payments
app.post(
  '/api/payments',
  asyncHandler(async (req, res) => {
    const db = await readDb();
    const { customerId, month, amount, method = 'UPI', date, note = '' } = req.body || {};
    const amt = round2(amount);
    if (!customerId || amt <= 0) {
      return res.status(400).json({ error: 'Customer and positive amount required' });
    }
    const payment = {
      id: `pay_${Date.now()}`,
      customerId,
      month: month || getCurrentMonth(),
      amount: amt,
      method,
      date: date || getCurrentDate(),
      note: String(note || '').trim(),
    };
    db.payments.push(payment);
    await writeDb(db);
    res.json({ ok: true, payment });
  })
);

app.delete(
  '/api/payments/:id',
  asyncHandler(async (req, res) => {
    const db = await readDb();
    db.payments = db.payments.filter((p) => p.id !== req.params.id);
    await writeDb(db);
    res.json({ ok: true });
  })
);

// Customer private Milk Card view
app.get(
  '/api/card/:token',
  asyncHandler(async (req, res) => {
    const db = await readDb();
    const customer = db.customers.find((c) => c.token === req.params.token);
    if (!customer) {
      return res.status(404).json({ error: 'Milk card link not found' });
    }
    const month = String(req.query.month || getCurrentMonth());
    const summary = computeMonthlySummary(db, customer.id, month);

    res.json({
      dairy: {
        dairyName: db.settings.dairyName,
        ownerPhone: db.settings.ownerPhone,
        upiId: db.settings.upiId,
      },
      ...summary,
    });
  })
);

// Demo helpers
app.post(
  '/api/demo/reset',
  asyncHandler(async (req, res) => {
    await resetToDemo();
    res.json({ ok: true });
  })
);

app.post(
  '/api/demo/clear',
  asyncHandler(async (req, res) => {
    await clearAllEntriesAndCustomers();
    res.json({ ok: true });
  })
);

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    status: 'healthy',
    storage: getStorageInfo(),
    uptime: Math.round(process.uptime()),
  });
});

app.use((err, req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

export default app;
