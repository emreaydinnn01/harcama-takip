const currencyFormatterCache = new Map<string, Intl.NumberFormat>();

export function formatCurrency(amount: number, currency = 'TRY'): string {
  let formatter = currencyFormatterCache.get(currency);
  if (!formatter) {
    formatter = new Intl.NumberFormat('tr-TR', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    currencyFormatterCache.set(currency, formatter);
  }
  return formatter.format(Number.isFinite(amount) ? amount : 0);
}

export function formatCompactCurrency(amount: number, currency = 'TRY'): string {
  const symbol = currency === 'TRY' ? '₺' : currency;
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    return `${sign}${(abs / 1_000_000).toFixed(1)}M ${symbol}`;
  }
  if (abs >= 10_000) {
    return `${sign}${(abs / 1_000).toFixed(1)}B ${symbol}`;
  }
  return `${sign}${Math.round(abs).toLocaleString('tr-TR')} ${symbol}`;
}

export function getMonthKey(date: Date | string): string {
  if (typeof date === 'string') {
    return date.slice(0, 7);
  }
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1 + deltaMonths, 1);
  return getMonthKey(d);
}

export function getDaysInMonth(monthKey: string): number {
  const [yStr, mStr] = monthKey.split('-');
  return new Date(Number(yStr), Number(mStr), 0).getDate();
}

export function buildDateInMonth(monthKey: string, dayOfMonth: number): string {
  const maxDay = getDaysInMonth(monthKey);
  const clamped = Math.max(1, Math.min(maxDay, Math.round(dayOfMonth)));
  return `${monthKey}-${String(clamped).padStart(2, '0')}`;
}

const TR_MONTHS = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
];

const TR_MONTHS_SHORT = [
  'Oca',
  'Şub',
  'Mar',
  'Nis',
  'May',
  'Haz',
  'Tem',
  'Ağu',
  'Eyl',
  'Eki',
  'Kas',
  'Ara',
];

export function formatMonthLabel(monthKey: string, short = false): string {
  const [yStr, mStr] = monthKey.split('-');
  const mIdx = Number(mStr) - 1;
  if (mIdx < 0 || mIdx > 11) return monthKey;
  return short ? `${TR_MONTHS_SHORT[mIdx]} ${yStr.slice(2)}` : `${TR_MONTHS[mIdx]} ${yStr}`;
}

export function formatDisplayDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts;
  const mIdx = Number(m) - 1;
  return `${Number(d)} ${TR_MONTHS_SHORT[mIdx] ?? m} ${y}`;
}

export function createId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Normalizes Turkish characters & case for reliable matching & duplicate detection.
 */
export function normalizeText(text: string): string {
  return text
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .replace(/İ/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Creates a deterministic fingerprint for duplicate detection (date + amount + normalized description).
 */
export function buildTransactionFingerprint(
  date: string,
  amount: number,
  description: string
): string {
  const cleanDesc = normalizeText(description).replace(/[^a-z0-9]/g, '').slice(0, 28);
  const cleanAmount = Math.abs(Number(amount)).toFixed(2);
  return `${date}|${cleanAmount}|${cleanDesc}`;
}
