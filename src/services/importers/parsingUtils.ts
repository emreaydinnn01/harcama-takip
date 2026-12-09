import type { Category, Expense, ImportDraftRow, Income } from '../../types/finance';
import { buildTransactionFingerprint, createId, getTodayISO, normalizeText } from '../../utils/formatters';
import {
  categorizeDescription,
  checkDuplicateTransaction,
  guessIncomeSource,
  isLikelyTransferOrCardPayment,
} from './categorizer';

const TR_MONTH_MAP: Record<string, number> = {
  oca: 1,
  ocak: 1,
  sub: 2,
  subat: 2,
  mar: 3,
  mart: 3,
  nis: 4,
  nisan: 4,
  may: 5,
  mayis: 5,
  haz: 6,
  haziran: 6,
  tem: 7,
  temmuz: 7,
  agu: 8,
  agustos: 8,
  eyl: 9,
  eylul: 9,
  eki: 10,
  ekim: 10,
  kas: 11,
  kasim: 11,
  ara: 12,
  aralik: 12,
};

export interface ParsedAmount {
  amount: number;
  signed: number;
  explicitPlus: boolean;
  explicitMinus: boolean;
}

/**
 * Parses Turkish & international formatted currency amounts:
 * "1.250,50 TL", "-450,00 ₺", "+3.000,00", "450.50", "(120,00)"
 */
export function parseTurkishAmount(raw: string | number): ParsedAmount | null {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw === 0) return null;
    return {
      amount: Math.round(Math.abs(raw) * 100) / 100,
      signed: raw,
      explicitPlus: raw > 0,
      explicitMinus: raw < 0,
    };
  }

  const trimmed = String(raw).trim();
  if (!trimmed) return null;

  const isParenNegative = /^\(.*\)$/.test(trimmed);
  const explicitMinus = isParenNegative || trimmed.startsWith('-') || /-\s*\d/.test(trimmed);
  const explicitPlus = trimmed.startsWith('+') || /\+\s*\d/.test(trimmed);

  const cleaned = trimmed
    .replace(/[₺$€]/g, '')
    .replace(/\b(TL|TRY|USD|EUR)\b/gi, '')
    .replace(/[()+\-\s]/g, '');

  if (!cleaned || !/\d/.test(cleaned)) return null;

  let normalized = cleaned;
  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');

  if (hasComma && hasDot) {
    // Determine which is the decimal separator by last occurrence
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      // Turkish style: 1.250,50
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      // US style: 1,250.50
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    const parts = cleaned.split(',');
    if (parts.length === 2 && parts[1].length <= 2) {
      normalized = `${parts[0]}.${parts[1]}`;
    } else {
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (hasDot) {
    const parts = cleaned.split('.');
    // If "1.250" (3 digits after dot), treat as thousands separator
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      normalized = cleaned.replace(/\./g, '');
    }
  }

  const num = Number(normalized);
  if (!Number.isFinite(num) || num <= 0) return null;

  const rounded = Math.round(num * 100) / 100;
  return {
    amount: rounded,
    signed: explicitMinus ? -rounded : rounded,
    explicitPlus,
    explicitMinus,
  };
}

/**
 * Parses Turkish & ISO dates, Excel serial numbers, and relative keywords ("Bugün", "Dün").
 */
export function parseTurkishDate(raw: unknown, fallbackYear = new Date().getFullYear()): string | null {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, '0');
    const d = String(raw.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  // Excel serial date
  if (typeof raw === 'number' && raw > 30000 && raw < 60000) {
    const utcDays = Math.floor(raw - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (!Number.isNaN(d.getTime())) {
      return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
        d.getUTCDate()
      ).padStart(2, '0')}`;
    }
  }

  const text = String(raw ?? '').trim();
  if (!text) return null;

  const norm = normalizeText(text);
  if (norm === 'bugun' || norm === 'today') return getTodayISO();
  if (norm === 'dun' || norm === 'yesterday') {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  }

  // ISO: YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = text.match(/(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  // Turkish numeric: DD.MM.YYYY or DD/MM/YY or DD.MM
  const trMatch = text.match(/\b(\d{1,2})[.\-/](\d{1,2})(?:[.\-/](\d{2,4}))?\b/);
  if (trMatch) {
    const d = Number(trMatch[1]);
    const m = Number(trMatch[2]);
    let y = trMatch[3] ? Number(trMatch[3]) : fallbackYear;
    if (y < 100) y += 2000;
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  // Turkish month name: "8 Aralık 2026" or "08 Ara"
  const wordMatch = norm.match(/\b(\d{1,2})\s+([a-z]+)(?:\s+(\d{4}))?\b/);
  if (wordMatch) {
    const d = Number(wordMatch[1]);
    const monthNum = TR_MONTH_MAP[wordMatch[2]];
    const y = wordMatch[3] ? Number(wordMatch[3]) : fallbackYear;
    if (monthNum && d >= 1 && d <= 31) {
      return `${y}-${String(monthNum).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  return null;
}

export function buildDraftRow(params: {
  date: string;
  description: string;
  amount: number;
  kindHint: 'expense' | 'income' | 'ignore';
  defaultPaymentMethodId: string;
  categories: Category[];
  existingExpenses: Expense[];
  existingIncomes: Income[];
  seenFingerprints: Set<string>;
  installmentTotal?: number;
  rawText?: string;
  confidence?: number;
}): ImportDraftRow {
  const cleanDesc = params.description.replace(/\s+/g, ' ').trim() || 'İsimsiz İşlem';
  // Only flag internal transfers / card payments on outflows; positive inflows into the main bank account are real incoming money
  const transfer = params.kindHint !== 'income' && isLikelyTransferOrCardPayment(cleanDesc);
  const kind: ImportDraftRow['kind'] = transfer ? 'ignore' : params.kindHint;

  const dup =
    kind === 'ignore'
      ? { isDuplicate: false }
      : checkDuplicateTransaction(
          params.date,
          params.amount,
          cleanDesc,
          kind,
          params.existingExpenses,
          params.existingIncomes,
          params.seenFingerprints
        );

  const fp = buildTransactionFingerprint(params.date, params.amount, cleanDesc);
  if (kind !== 'ignore') {
    params.seenFingerprints.add(fp);
  }

  return {
    tempId: createId('imp'),
    date: params.date,
    description: cleanDesc,
    amount: Math.round(Math.abs(params.amount) * 100) / 100,
    kind,
    categoryId: categorizeDescription(cleanDesc, params.categories),
    paymentMethodId: params.defaultPaymentMethodId,
    incomeSourceType: guessIncomeSource(cleanDesc),
    installmentTotal: Math.max(1, params.installmentTotal ?? 1),
    isDuplicate: dup.isDuplicate,
    duplicateReason: dup.reason,
    selected: kind !== 'ignore' && !dup.isDuplicate,
    rawText: params.rawText,
    confidence: params.confidence,
  };
}

export interface FreeTextParseOptions {
  assumeExpenseWhenUnsigned?: boolean;
  /**
   * Only enabled for manual Quick Paste ("08.12 Migros 450").
   * Disabled for PDF statements and OCR screenshots so card last-4 digits (e.g. 1234),
   * terminal IDs, branch codes, and years are never mistaken for currency amounts.
   */
  allowPlainIntegerAmounts?: boolean;
}

const SKIP_LINE_PATTERNS: RegExp[] = [
  /\b(kullanilabilir\s+bakiye|guncel\s+bakiye|onceki\s+bakiye|donem\s+sonu\s+bakiye|devreden\s+bakiye|hesap\s+bakiyesi|kalan\s+bakiye)\b/,
  /\b(toplam\s+borc|donem\s+borcu|asgari\s+odeme|son\s+odeme\s+tarihi|hesap\s+kesim|kullanilabilir\s+limit|kart\s+limiti|kredi\s+limiti)\b/,
  /\b(toplam\s+harcama|toplam\s+tutar|genel\s+toplam|ara\s+toplam|donem\s+ici\s+toplam|donem\s+ici\s+islemler)\b/,
  /\b(musteri\s+no|musteri\s+numarasi|hesap\s+no|sube\s+kodu|mersis|ticaret\s+sicil|sayfa\s+\d+)\b/,
  /^(tarih|islem\s+tarihi|valor|aciklama|islem|tutar|bakiye|hesap\s+ozeti|ekstre)\b/,
];

/**
 * Removes non-monetary numeric tokens (dates, times, masked card numbers like ****1234,
 * IBANs, long reference/receipt IDs) BEFORE scanning for currency amounts.
 */
function stripNonMonetaryNumbers(line: string): string {
  return line
    .replace(/\bTR\d{2}[\s\d]{16,32}\b/gi, ' ')
    .replace(/\b\d{4}[\s\-]?\d{4}[\s\-]?\d{4}[\s\-]?\d{4}\b/g, ' ')
    .replace(/\b\d{0,6}\*{2,}[\s*]*\d{4}\b/g, ' ')
    .replace(/\*{2,}\s*\d{4}\b/g, ' ')
    .replace(/\bkart(?:\s*no)?\s*[:#-]?\s*[\d*X ]{4,}/gi, ' ')
    .replace(/\b(?:fis|ref|referans|onay|dekont|terminal|islem)\s*(?:no|kodu)?\s*[:#-]?\s*\d+\b/gi, ' ')
    .replace(/\b\d{4}[.\-/]\d{1,2}[.\-/]\d{1,2}\b/g, ' ')
    .replace(/\b\d{1,2}[.\-/]\d{1,2}(?:[.\-/]\d{2,4})?\b/g, ' ')
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, ' ')
    .replace(/\b\d{7,}\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts structured transaction draft rows from free-form text (PDF statements, OCR output, or pasted notes).
 */
export function extractTransactionsFromFreeText(
  text: string,
  defaultPaymentMethodId: string,
  categories: Category[],
  existingExpenses: Expense[],
  existingIncomes: Income[],
  options?: FreeTextParseOptions
): ImportDraftRow[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 2);

  const assumeExpense = options?.assumeExpenseWhenUnsigned ?? true;
  const allowPlainIntegers = options?.allowPlainIntegerAmounts ?? false;
  const rows: ImportDraftRow[] = [];
  const seenFingerprints = new Set<string>();

  let currentDate = getTodayISO();
  let pendingDesc = '';

  const currencyGlobalRegex =
    /([+-]?\s*\d{1,3}(?:\.\d{3})*,\d{2}|[+-]?\s*\d+(?:[.,]\d{1,2})?)\s*(?:TL|TRY|₺)/gi;
  const decimalGlobalRegex =
    /([+-]?\s*\d{1,3}(?:\.\d{3})*,\d{2}|[+-]?\s*\d+\.\d{2})\b/g;
  const cleanupAmountRegex =
    /([+-]?\s*\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{2})|[+-]?\s*\d+(?:[.,]\d{1,2})?)\s*(?:TL|TRY|₺)\b|([+-]?\s*\d{1,3}(?:\.\d{3})*,\d{2}|[+-]?\s*\d+\.\d{2})\b/gi;
  const installmentRegex = /(\d{1,2})\s*taksit/i;

  for (const rawLine of lines) {
    const norm = normalizeText(rawLine);

    // Skip balance summaries, limits, headers, and account metadata lines
    if (SKIP_LINE_PATTERNS.some((re) => re.test(norm))) {
      pendingDesc = '';
      continue;
    }
    if (norm.includes('bakiye') && !norm.includes('harcama') && !norm.includes('yukleme')) {
      pendingDesc = '';
      continue;
    }

    const detectedDate = parseTurkishDate(rawLine);
    const cleanedLine = stripNonMonetaryNumbers(rawLine);

    const currencyMatches = Array.from(cleanedLine.matchAll(currencyGlobalRegex));
    const decimalMatches = Array.from(cleanedLine.matchAll(decimalGlobalRegex));

    // Pure date header line (common in mobile banking screenshots: "8 Aralık 2026" or "08.11.2026")
    if (
      detectedDate &&
      currencyMatches.length === 0 &&
      decimalMatches.length === 0 &&
      (!allowPlainIntegers || !/(?:^|\s)[+-]?\d{1,6}(?:\s+\d{1,2}\s*taksit)?$/i.test(cleanedLine)) &&
      rawLine.length <= 28
    ) {
      currentDate = detectedDate;
      pendingDesc = '';
      continue;
    }

    // Extract transaction amount cleanly
    let amountToken: string | null = null;
    if (currencyMatches.length >= 2) {
      // Statement row with [transaction amount] + [running balance]: prefer explicit sign, else leftmost
      const signed = currencyMatches.find((m) => /^[+-]/.test(m[0].trim()));
      amountToken = (signed ?? currencyMatches[0])[0];
    } else if (currencyMatches.length === 1) {
      amountToken = currencyMatches[0][0];
    } else if (decimalMatches.length >= 2) {
      // Statement row with [transaction amount] + [running balance] without TL suffix
      const signed = decimalMatches.find((m) => /^[+-]/.test(m[0].trim()));
      amountToken = (signed ?? decimalMatches[decimalMatches.length - 2])[0];
    } else if (decimalMatches.length === 1) {
      amountToken = decimalMatches[0][0];
    } else if (allowPlainIntegers) {
      // Quick-paste fallback ONLY: "08.12 Migros 450"
      const tailInt = cleanedLine.match(/(?:^|\s)([+-]?\d{1,6})(?:\s+\d{1,2}\s*taksit)?$/i);
      if (tailInt) {
        amountToken = tailInt[1];
      }
    }

    if (!amountToken) {
      // Potential merchant/description line right before a standalone amount line in mobile screenshots
      const letterCount = (cleanedLine.match(/[a-zA-ZçğıöşüÇĞİÖŞÜ]/g) ?? []).length;
      if (letterCount >= 3 && cleanedLine.length <= 80) {
        pendingDesc = cleanedLine;
        if (detectedDate) currentDate = detectedDate;
      }
      continue;
    }

    const parsedAmt = parseTurkishAmount(amountToken);
    if (!parsedAmt || parsedAmt.amount <= 0) continue;

    const lineDate = detectedDate ?? currentDate;
    if (detectedDate) currentDate = detectedDate;

    // Strip amounts & installment label from cleaned line to isolate description
    let desc = cleanedLine
      .replace(installmentRegex, ' ')
      .replace(cleanupAmountRegex, ' ')
      .replace(amountToken, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (allowPlainIntegers) {
      desc = desc.replace(/(?:^|\s)[+-]?\d{1,6}$/, '').trim();
    }

    if (desc.length < 2 && pendingDesc) {
      desc = pendingDesc;
    }
    pendingDesc = '';

    // Require at least 2 alphabetic characters in the description so stray numeric fragments are skipped
    if ((desc.match(/[a-zA-ZçğıöşüÇĞİÖŞÜ]/g) ?? []).length < 2) continue;

    const instMatch = rawLine.match(installmentRegex);
    const installmentTotal = instMatch ? Math.max(1, Math.min(24, Number(instMatch[1]))) : 1;

    let kindHint: 'expense' | 'income' = 'expense';
    if (parsedAmt.explicitPlus) {
      kindHint = 'income';
    } else if (parsedAmt.explicitMinus) {
      kindHint = 'expense';
    } else if (!assumeExpense && (norm.includes('gelen') || norm.includes('burs') || norm.includes('iade'))) {
      kindHint = 'income';
    }

    rows.push(
      buildDraftRow({
        date: lineDate,
        description: desc,
        amount: parsedAmt.amount,
        kindHint,
        defaultPaymentMethodId,
        categories,
        existingExpenses,
        existingIncomes,
        seenFingerprints,
        installmentTotal,
        rawText: rawLine,
      })
    );
  }

  return rows;
}

export interface ParsedNaturalIncome {
  title: string;
  amount: number;
  date: string;
}

/**
 * Parses a quick single-line natural income note like:
 * - "Maaş 28000"
 * - "05.11 freelance 4.5k"
 * - "Nakit 1000 tl"
 */
export function parseNaturalIncomeLine(
  input: string,
  fallbackDate: string
): ParsedNaturalIncome | null {
  const raw = input.trim();
  if (!raw) return null;

  const detectedDate = parseTurkishDate(raw) ?? fallbackDate;

  // Strip dates first so "05.11" is never mistaken for 5.11 TL
  const withoutDates = raw
    .replace(/\b\d{4}[.\-/]\d{1,2}[.\-/]\d{1,2}\b/g, ' ')
    .replace(/\b\d{1,2}[.\-/]\d{1,2}(?:[.\-/]\d{2,4})?\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Match shorthand "4k" / "2.5k" / "2,5k" or standard numbers "1000", "1.500,50 TL", "500 ₺"
  const kMatch = withoutDates.match(/\b(\d+(?:[.,]\d+)?)\s*k\b/i);
  let amount: number | null = null;
  let matchedToken = '';

  if (kMatch) {
    const val = parseFloat(kMatch[1].replace(',', '.'));
    if (Number.isFinite(val) && val > 0) {
      amount = Math.round(val * 1000 * 100) / 100;
      matchedToken = kMatch[0];
    }
  } else {
    const numMatch = withoutDates.match(
      /([+-]?\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|[+-]?\d+(?:[.,]\d{1,2})?)\s*(?:TL|TRY|₺)?\b/i
    );
    if (numMatch) {
      const parsed = parseTurkishAmount(numMatch[0]);
      if (parsed && parsed.amount > 0) {
        amount = parsed.amount;
        matchedToken = numMatch[0];
      }
    }
  }

  if (!amount || amount <= 0) return null;

  const title = withoutDates
    .replace(matchedToken, ' ')
    .replace(/\b(tl|try|₺)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    title: title || 'Nakit giriş',
    amount,
    date: detectedDate,
  };
}
