import express from 'express';
import nodemailer from 'nodemailer';
import {
  clearAllData,
  computeMonthlySummary,
  getStorageInfo,
  importDb,
  readDb,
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

// Public info for login header
app.get(
  '/api/public/info',
  asyncHandler(async (req, res) => {
    const db = await readDb();
    res.json({
      dairyName: db.settings.dairyName,
      rates: db.settings.rates,
      storage: getStorageInfo(),
      customerCount: db.customers.length,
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
    return res.status(401).json({ ok: false, error: 'Incorrect PIN' });
  })
);

// Owner dashboard data
app.get(
  '/api/owner/dashboard',
  asyncHandler(async (req, res) => {
    const db = await readDb();
    const month = String(req.query.month || getCurrentMonth());
    const date = String(req.query.date || getCurrentDate());

    const customers = db.customers.map((cust) => {
      const summary = computeMonthlySummary(db, cust.id, month);
      const dayEntry = db.entries[`${cust.id}_${date}`] || null;
      return {
        ...summary,
        dayEntry,
      };
    });

    res.json({
      storage: getStorageInfo(),
      settings: {
        dairyName: db.settings.dairyName,
        ownerPhone: db.settings.ownerPhone,
        upiId: db.settings.upiId,
        backupEmail: db.settings.backupEmail || '',
        rates: db.settings.rates,
      },
      month,
      date,
      customers,
    });
  })
);

// Single customer monthly summary (for viewing/editing full month calendar)
app.get(
  '/api/owner/customers/:id/month',
  asyncHandler(async (req, res) => {
    const db = await readDb();
    const month = String(req.query.month || getCurrentMonth());
    const summary = computeMonthlySummary(db, req.params.id, month);
    if (!summary) {
      return res.status(404).json({ error: 'Customer not found' });
    }
    res.json(summary);
  })
);

// Update dairy settings & rates
app.put(
  '/api/owner/settings',
  asyncHandler(async (req, res) => {
    const db = await readDb();
    const { dairyName, ownerPhone, upiId, backupEmail, ownerPin, rates } = req.body || {};

    if (dairyName !== undefined) {
      db.settings.dairyName = String(dairyName).trim() || db.settings.dairyName;
    }
    if (ownerPhone !== undefined) db.settings.ownerPhone = String(ownerPhone).trim();
    if (upiId !== undefined) db.settings.upiId = String(upiId).trim();
    if (backupEmail !== undefined) db.settings.backupEmail = String(backupEmail).trim();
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

    const id = `c${Date.now()}`;
    const newCustomer = {
      id,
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

    const { name, phone, primaryProduct, customRates } = req.body || {};
    const existing = db.customers[idx];

    db.customers[idx] = {
      ...existing,
      name: name !== undefined ? String(name).trim() || existing.name : existing.name,
      phone: phone !== undefined ? String(phone).replace(/\D/g, '').slice(-10) : existing.phone,
      primaryProduct: ['cow', 'buffalo', 'ghee'].includes(primaryProduct)
        ? primaryProduct
        : existing.primaryProduct,
      customRates: customRates !== undefined ? customRates : existing.customRates,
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

// Save or clear daily entry (owner-only; Zero-by-default: 0 deletes entry)
app.post(
  '/api/entries',
  asyncHandler(async (req, res) => {
    const db = await readDb();
    const {
      customerId,
      date,
      cowLiters = 0,
      buffaloLiters = 0,
      gheeGrams = 0,
      note = '',
    } = req.body || {};

    const customer = db.customers.find((c) => c.id === customerId);
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({ error: 'Valid date (YYYY-MM-DD) is required' });
    }

    const key = `${customer.id}_${date}`;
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
      updatedAt: new Date().toISOString(),
    };

    db.entries[key] = entry;
    await writeDb(db);
    res.json({ ok: true, entry });
  })
);

// Payments
app.post(
  '/api/payments',
  asyncHandler(async (req, res) => {
    const db = await readDb();
    const { customerId, month, amount, method = 'Cash', date, note = '' } = req.body || {};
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

// Export full JSON backup
app.get(
  '/api/owner/export',
  asyncHandler(async (req, res) => {
    const db = await readDb();
    const date = getCurrentDate();
    res.setHeader('Content-Type', 'application/json');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="milk-backup-${date}.json"`
    );
    res.send(JSON.stringify(db, null, 2));
  })
);

// Restore from JSON backup
app.post(
  '/api/owner/import',
  asyncHandler(async (req, res) => {
    const restored = await importDb(req.body);
    res.json({
      ok: true,
      customerCount: restored.customers.length,
      entryCount: Object.keys(restored.entries).length,
    });
  })
);

// Email backup + monthly summary to Gmail
app.post(
  '/api/owner/email-backup',
  asyncHandler(async (req, res) => {
    const db = await readDb();
    const month = String(req.body?.month || getCurrentMonth());
    const toEmail = String(
      req.body?.toEmail || db.settings.backupEmail || process.env.GMAIL_USER || ''
    ).trim();

    if (!toEmail) {
      return res.status(400).json({ error: 'Please enter your Gmail address first.' });
    }

    const lines = [
      `${db.settings.dairyName} - Backup & Monthly Summary (${month})`,
      `Customers: ${db.customers.length}`,
      '',
    ];
    let grandTotal = 0;
    let grandDue = 0;
    for (const c of db.customers) {
      const s = computeMonthlySummary(db, c.id, month);
      grandTotal = round2(grandTotal + s.totalBill);
      grandDue = round2(grandDue + s.balanceDue);
      lines.push(
        `- ${c.name}: Cow ${s.cowLiters}L | Buf ${s.buffaloLiters}L | Ghee ${s.gheeGrams}g | Bill ₹${s.totalBill} | Due ₹${s.balanceDue}`
      );
    }
    lines.push('');
    lines.push(`Grand Total: ₹${grandTotal} | Total Due: ₹${grandDue}`);

    const summaryText = lines.join('\n');
    const gmailUser = process.env.GMAIL_USER || '';
    const gmailPass = process.env.GMAIL_APP_PASSWORD || '';

    if (gmailUser && gmailPass) {
      const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: { user: gmailUser, pass: gmailPass },
      });

      const date = getCurrentDate();
      await transporter.sendMail({
        from: `"${db.settings.dairyName}" <${gmailUser}>`,
        to: toEmail,
        subject: `${db.settings.dairyName} Backup (${date})`,
        text: `${summaryText}\n\nFull JSON backup is attached so you can restore anytime.`,
        attachments: [
          {
            filename: `milk-backup-${date}.json`,
            content: JSON.stringify(db, null, 2),
            contentType: 'application/json',
          },
        ],
      });

      return res.json({ ok: true, sentViaSmtp: true, toEmail });
    }

    // Fallback: return Gmail Compose URL so user can save summary to their Gmail in 1 click
    const subject = encodeURIComponent(`${db.settings.dairyName} Summary (${month})`);
    const body = encodeURIComponent(summaryText);
    const gmailComposeUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
      toEmail
    )}&su=${subject}&body=${body}`;

    return res.json({
      ok: true,
      sentViaSmtp: false,
      gmailComposeUrl,
      summaryText,
    });
  })
);

// Clear all data
app.post(
  '/api/owner/clear',
  asyncHandler(async (req, res) => {
    await clearAllData();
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
