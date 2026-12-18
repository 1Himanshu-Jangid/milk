export function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

export function formatRupees(amount) {
  const val = round2(amount || 0);
  return (
    '₹' +
    val.toLocaleString('en-IN', {
      minimumFractionDigits: val % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    })
  );
}

export function formatGrams(grams) {
  const g = Math.round(Number(grams || 0));
  if (g <= 0) return '0g';
  if (g >= 1000) {
    const kg = round2(g / 1000);
    return `${kg} kg`;
  }
  return `${g}g`;
}

export function getTodayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function shiftDateStr(dateStr, deltaDays) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return getTodayStr();
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
}

export function getCurrentMonthStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function shiftMonthStr(monthStr, delta) {
  if (!monthStr || !/^\d{4}-\d{2}$/.test(monthStr)) return getCurrentMonthStr();
  const [y, m] = monthStr.split('-').map(Number);
  const dt = new Date(y, m - 1 + delta, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

export function getMonthLabel(monthStr) {
  if (!monthStr || !/^\d{4}-\d{2}$/.test(monthStr)) return '';
  const [y, m] = monthStr.split('-').map(Number);
  const dt = new Date(y, m - 1, 1);
  return dt.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

export function formatPrettyDate(dateStr) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatShortDate(dateStr) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
  });
}

export function getMonthDates(monthStr) {
  if (!monthStr || !/^\d{4}-\d{2}$/.test(monthStr)) return [];
  const [y, m] = monthStr.split('-').map(Number);
  const days = new Date(y, m, 0).getDate();
  const list = [];
  for (let d = 1; d <= days; d++) {
    const dateStr = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const dt = new Date(y, m - 1, d);
    list.push({
      day: d,
      dateStr,
      weekday: dt.toLocaleDateString('en-IN', { weekday: 'short' }),
      label: dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
    });
  }
  return list;
}

export function buildWhatsAppBillText({ dairyName, upiId, summary, includeDaily = true }) {
  const lines = [
    `Namaste ${summary.customer.name} ji,`,
    `Your Dairy Bill from *${dairyName}* for *${getMonthLabel(summary.month)}*:`,
    '',
  ];

  if (includeDaily && summary.dailyEntries?.length > 0) {
    lines.push('*Day-by-Day Record:*');
    for (const e of summary.dailyEntries) {
      const parts = [];
      if (Number(e.cowLiters) > 0) parts.push(`${e.cowLiters}L Cow Milk`);
      if (Number(e.buffaloLiters) > 0) parts.push(`${e.buffaloLiters}L Buffalo Milk`);
      const cg = Number(e.cowGheeGrams || 0);
      const bg = Number(e.buffaloGheeGrams || 0);
      if (cg > 0) parts.push(`${formatGrams(cg)} Cow Ghee`);
      if (bg > 0) parts.push(`${formatGrams(bg)} Buffalo Ghee`);
      if (cg === 0 && bg === 0 && Number(e.gheeGrams) > 0) {
        parts.push(`${formatGrams(e.gheeGrams)} Ghee`);
      }
      lines.push(`${formatShortDate(e.date)}: ${parts.join(' + ')} (${formatRupees(e.dayAmount)})`);
    }
    lines.push('');
  }

  lines.push('*Monthly Summary:*');
  if (summary.cowLiters > 0) {
    lines.push(
      `• Cow Milk: ${summary.cowLiters} L × ₹${summary.rates.cow} = *${formatRupees(summary.cowAmount)}*`
    );
  }
  if (summary.buffaloLiters > 0) {
    lines.push(
      `• Buffalo Milk: ${summary.buffaloLiters} L × ₹${summary.rates.buffalo} = *${formatRupees(summary.buffaloAmount)}*`
    );
  }
  if (summary.cowGheeGrams > 0) {
    lines.push(
      `• Cow Ghee: ${formatGrams(summary.cowGheeGrams)} × ₹${summary.rates.cowGhee}/kg = *${formatRupees(summary.cowGheeAmount)}*`
    );
  }
  if (summary.buffaloGheeGrams > 0) {
    lines.push(
      `• Buffalo Ghee: ${formatGrams(summary.buffaloGheeGrams)} × ₹${summary.rates.buffaloGhee}/kg = *${formatRupees(summary.buffaloGheeAmount)}*`
    );
  }

  if (
    summary.cowLiters === 0 &&
    summary.buffaloLiters === 0 &&
    Number(summary.cowGheeGrams || 0) === 0 &&
    Number(summary.buffaloGheeGrams || 0) === 0
  ) {
    lines.push('• No purchases recorded this month (₹0)');
  }

  lines.push('');
  lines.push(`*Total Bill:* ${formatRupees(summary.totalBill)}`);
  if (summary.totalPaid > 0) {
    lines.push(`Paid so far: ${formatRupees(summary.totalPaid)}`);
  }
  lines.push(`*Balance Due:* ${formatRupees(summary.balanceDue)}`);

  if (upiId) {
    lines.push(`UPI ID: ${upiId}`);
  }

  return lines.join('\n');
}

export function buildWhatsAppUrl(phone, text) {
  const clean = String(phone || '').replace(/\D/g, '');
  const withCountry = clean.length === 10 ? `91${clean}` : clean;
  const encoded = encodeURIComponent(text);
  if (withCountry) {
    return `https://wa.me/${withCountry}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}
