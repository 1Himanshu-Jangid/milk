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
  const [y, m] = monthStr.split('-').map(Number);
  const dt = new Date(y, m - 1 + delta, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

export function getMonthLabel(monthStr) {
  const [y, m] = monthStr.split('-').map(Number);
  const dt = new Date(y, m - 1, 1);
  return dt.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

export function formatPrettyDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function buildWhatsAppBillText({ dairyName, upiId, summary }) {
  const lines = [
    `Namaste ${summary.customer.name} ji,`,
    `Your Dairy Bill from *${dairyName}* for *${getMonthLabel(summary.month)}*:`,
    '',
  ];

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
  if (summary.gheeGrams > 0) {
    lines.push(
      `• Desi Ghee: ${formatGrams(summary.gheeGrams)} × ₹${summary.rates.ghee}/kg = *${formatRupees(summary.gheeAmount)}*`
    );
  }

  if (summary.cowLiters === 0 && summary.buffaloLiters === 0 && summary.gheeGrams === 0) {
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
