import type { Category, Expense, ImportDraftRow, Income } from '../../types/finance';
import { getTodayISO, normalizeText } from '../../utils/formatters';
import { buildDraftRow, parseTurkishAmount, parseTurkishDate } from './parsingUtils';

/**
 * Detects Yapı Kredi Vadesiz Hesap Hareketleri PDF text.
 */
export function isYapiKrediAccountStatement(rawText: string): boolean {
  const norm = normalizeText(rawText);
  return (
    norm.includes('yapi ve kredi bankasi') ||
    (norm.includes('hesap hareketleri') && norm.includes('islem tutari') && norm.includes('bakiye')) ||
    /\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}:\d{2}\s+/.test(rawText)
  );
}

/**
 * Detects Yapı Kredi / KoçAilem Credit Card Statement screenshot / PDF text.
 */
export function isYapiKrediCardStatement(rawText: string): boolean {
  const norm = normalizeText(rawText);
  return (
    norm.includes('kocailem') ||
    (norm.includes('kart numarasi') && (norm.includes('kalan tutar') || norm.includes('tutar(tl)'))) ||
    (norm.includes('islem tarihi') && norm.includes('islemler') && norm.includes('puan'))
  );
}

const YK_ACCOUNT_HEADER_NOISE: RegExp[] = [
  /^hesap hareketleri\b/,
  /^yapi ve kredi bankasi/,
  /^www\.yapikredi/,
  /^ticaret sicil/,
  /^mersis no/,
  /^isletmenin merkezi/,
  /^blok \d+/,
  /^[tf]:\s*\(?\d/,
  /^musteri adi/,
  /^musteri numarasi/,
  /^sube\s*:/,
  /^hesap adi\s*:/,
  /^iban\/hesap/,
  /^kullanilabilir bakiye/,
  /^tarih araligi/,
  /^tarih\s+saat\s+islem/,
  /^\d+\s*\/\s*\d+$/,
  /diger bekleyen islemler/,
];

function cleanYapiKrediAccountDesc(raw: string): string {
  let s = raw
    // Remove Yapı Kredi column prefixes ("Diğer Diğer", "Para Gönder Internet - Mobil", etc.)
    .replace(/\b(?:Para\s+Gönder|Diğer)\s+(?:Internet\s*-\s*Mobil|Diğer)\b/gi, ' ')
    .replace(/\b(?:Internet\s*-\s*Mobil)\b/gi, ' ')
    // Remove POS / EPOS technical prefixes
    .replace(/\b(?:POS\s+TMSZ|EPOS)\s+/gi, '')
    // Remove card masked number + trailing 4-digit card last4 + 4-digit DDMM suffix (e.g. "1234 3011")
    .replace(/\b\d{6}\*+\d{4}\s+\d{4}(?:\s+\d{4})?\b/g, 'Kart')
    .replace(/\s+\d{4}\s+\d{4}\b/g, ' ')
    .replace(/\s+\d{4}\s*$/g, ' ')
    // Remove stray replacement characters or long trailing reference ids
    .replace(/\uFFFD/g, ' ')
    .replace(/-\s*-\d{6,}\b/g, ' ')
    .replace(/\b\d{8,}\b/g, ' ')
    .replace(/\s*-\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (/^ATM\b/i.test(s)) {
    return 'ATM Nakit Çekim';
  }
  return s || 'Yapı Kredi İşlemi';
}

/**
 * Parses Yapı Kredi Vadesiz TL Hesap Hareketleri PDF text.
 * Handles 1-, 2-, and 3-line wrapped descriptions above each dated row,
 * extracts exact signed İşlem Tutarı while ignoring Bakiye and card last-4 digits.
 */
export function parseYapiKrediAccountStatement(
  rawText: string,
  defaultPaymentMethodId: string,
  categories: Category[],
  existingExpenses: Expense[],
  existingIncomes: Income[]
): ImportDraftRow[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const rows: ImportDraftRow[] = [];
  const seenFingerprints = new Set<string>();
  let pendingDescLines: string[] = [];

  // Matches a Yapı Kredi dated transaction line: "30/11/2026 12:56:45 ... -123,00 TL 1.267,50 TL"
  const datedRowStart = /^(\d{2}\/\d{2}\/\d{4})\s+(\d{2}:\d{2}:\d{2})\s+(.*)$/;
  const tlAmountsRegex = /([+-]?\d{1,3}(?:\.\d{3})*,\d{2})\s*TL\b/gi;

  for (const line of lines) {
    const norm = normalizeText(line);

    // Ignore page headers, bank legal footers, and account metadata
    if (YK_ACCOUNT_HEADER_NOISE.some((re) => re.test(norm))) {
      pendingDescLines = [];
      continue;
    }

    const rowMatch = datedRowStart.exec(line);
    if (rowMatch) {
      const dateStr = parseTurkishDate(rowMatch[1]) ?? getTodayISO();
      const rest = rowMatch[3];

      // Find all TL amounts on this line: [İşlem Tutarı, Bakiye]
      const tlMatches = Array.from(rest.matchAll(tlAmountsRegex));
      if (tlMatches.length === 0) {
        // Wrapped line where date/channel sits on this line and description/amounts follow below
        pendingDescLines.push(line);
        continue;
      }

      // Leftmost TL amount is İşlem Tutarı; rightmost is Bakiye
      const txAmountRaw = tlMatches[0][1];
      const parsedAmt = parseTurkishAmount(txAmountRaw);
      if (!parsedAmt || parsedAmt.amount <= 0) {
        pendingDescLines = [];
        continue;
      }

      // Extract description portion before the first TL amount
      const firstAmtIdx = tlMatches[0].index ?? rest.length;
      const inlineDesc = rest.slice(0, firstAmtIdx).trim();

      // Combine buffered wrapped lines (which appeared right above in PDF) + inline desc
      const combinedRawDesc = [...pendingDescLines, inlineDesc].join(' ');
      pendingDescLines = [];

      const cleanDesc = cleanYapiKrediAccountDesc(combinedRawDesc);
      const normCombined = normalizeText(combinedRawDesc);

      // In Yapı Kredi Account Statements: negative = outflow (expense), positive = inflow (income)
      const kindHint: 'expense' | 'income' = parsedAmt.explicitMinus
        ? 'expense'
        : normCombined.includes('gelen')
          ? 'income'
          : 'income';

      rows.push(
        buildDraftRow({
          date: dateStr,
          description: cleanDesc,
          amount: parsedAmt.amount,
          kindHint,
          defaultPaymentMethodId,
          categories,
          existingExpenses,
          existingIncomes,
          seenFingerprints,
          rawText: combinedRawDesc,
        })
      );
      continue;
    }

    // Check if this line is a continuation line that ALSO ends with amounts (when PDF split date line from amount line!)
    const standaloneTlMatches = Array.from(line.matchAll(tlAmountsRegex));
    if (standaloneTlMatches.length >= 2 && pendingDescLines.length > 0) {
      // Find any buffered date from pendingDescLines
      let foundDate: string | null = null;
      const descParts: string[] = [];
      for (const p of pendingDescLines) {
        const dm = /^(\d{2}\/\d{2}\/\d{4})\s+\d{2}:\d{2}:\d{2}\s*(.*)$/.exec(p);
        if (dm) {
          foundDate = parseTurkishDate(dm[1]);
          if (dm[2]) descParts.push(dm[2]);
        } else {
          descParts.push(p);
        }
      }
      if (foundDate) {
        const txAmountRaw = standaloneTlMatches[0][1];
        const parsedAmt = parseTurkishAmount(txAmountRaw);
        const firstIdx = standaloneTlMatches[0].index ?? line.length;
        const tailDesc = line.slice(0, firstIdx).trim();
        if (tailDesc) descParts.push(tailDesc);

        const combined = descParts.join(' ');
        pendingDescLines = [];

        if (parsedAmt && parsedAmt.amount > 0) {
          rows.push(
            buildDraftRow({
              date: foundDate,
              description: cleanYapiKrediAccountDesc(combined),
              amount: parsedAmt.amount,
              kindHint: parsedAmt.explicitMinus ? 'expense' : 'income',
              defaultPaymentMethodId,
              categories,
              existingExpenses,
              existingIncomes,
              seenFingerprints,
              rawText: combined,
            })
          );
        }
        continue;
      }
    }

    // Otherwise buffer this line as a wrapped description above the next dated row
    // (Skip lone punctuation or short numeric noise)
    if (/[a-zA-ZçğıöşüÇĞİÖŞÜ]{2,}/.test(line) && !/^\d+\s*\/\s*\d+$/.test(line)) {
      pendingDescLines.push(line);
      // Keep buffer bounded so unrelated page text never leaks too far
      if (pendingDescLines.length > 4) {
        pendingDescLines.shift();
      }
    }
  }

  return rows;
}

const TR_MONTH_REGEX_PART =
  '(ocak|subat|şubat|mart|nisan|mayis|mayıs|haziran|temmuz|agustos|ağustos|eylul|eylül|ekim|kasim|kasım|aralik|aralık)';

// Allows missing spaces from OCR (e.g. "04Kasım2026", "08Kasım 2026") and leading contactless icon artifacts
const CARD_DATE_REGEX = new RegExp(
  `(?:^|[^\\d])(\\d{1,2})\\s*${TR_MONTH_REGEX_PART}\\s*(20\\d{2})\\b`,
  'i'
);

const CARD_INSTALLMENT_SUBLINE_REGEX =
  /(\d{1,3}(?:[.\s]\d{3})*[.,\s]\d{2})\s*TL['’`]?lik\s+i[şs]lemin\s+(\d{1,2})\s*\/\s*(\d{1,2})\s*taksi[td]i/i;

function cleanCardMerchantName(raw: string): string {
  return raw
    // Remove leading OCR artifacts from contactless icon or dashes ("— ", "~~ ", "© ")
    .replace(/^[—–\-~©“”"'`*=•·\s]+/, '')
    // Remove trailing country tags & OCR dash separators ("— TR", "TR", "IRIR")
    .replace(/\s*[—–\-~]*\s*TR\s*$/i, '')
    .replace(/\s+IRIR\s*$/i, '')
    .replace(/\s+\d{1,2}\s*$/g, '') // stray 1-2 digit terminal / puan suffix
    .replace(/\s+[—–\-~]+\s+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parses Yapı Kredi / KoçAilem Credit Card statement screenshots & PDFs.
 * - Handles contactless icon OCR artifacts before "DD Ay YYYY" dates
 * - Picks Tutar(TL) (leftmost decimal amount), ignoring Kalan Tutar/Taksit and Puan
 * - Skips "İşlem Tutarı: XX,XX TRY TRY Karşılığı" currency echo lines
 * - Attaches "X,XX TL'lik işlemin 4 / 6 taksidi" metadata to the previous row
 *   instead of creating a duplicate expense, and aligns installment billing month
 *   to the statement's dominant billing month so monthly totals match TOPLAM!
 */
export function parseYapiKrediCardStatement(
  rawText: string,
  defaultPaymentMethodId: string,
  categories: Category[],
  existingExpenses: Expense[],
  existingIncomes: Income[]
): ImportDraftRow[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const rows: ImportDraftRow[] = [];
  const seenFingerprints = new Set<string>();
  const decimalRegex = /([+-]?\d{1,3}(?:\.\d{3})*,\d{2})\b/g;

  // First pass: detect dominant statement month (e.g. "2026-11") so prior-month installments
  // billed on this statement land in this statement's month cleanly!
  const monthCounts = new Map<string, number>();
  for (const line of lines) {
    const dm = CARD_DATE_REGEX.exec(line);
    if (dm) {
      const parsed = parseTurkishDate(`${dm[1]} ${dm[2]} ${dm[3]}`);
      if (parsed) {
        const mk = parsed.slice(0, 7);
        monthCounts.set(mk, (monthCounts.get(mk) ?? 0) + 1);
      }
    }
  }
  let dominantMonth: string | null = null;
  let maxCount = 0;
  for (const [mk, count] of monthCounts.entries()) {
    if (count > maxCount) {
      maxCount = count;
      dominantMonth = mk;
    }
  }

  for (const line of lines) {
    const norm = normalizeText(line);

    // Skip headers, card metadata, totals, and foreign-currency echo lines
    if (
      norm.includes('kart numarasi') ||
      norm.includes('kocailem') ||
      norm.includes('islem tarihi') ||
      norm.includes('kalan tutar') ||
      norm.includes('islem tutari:') ||
      norm.includes('islem tutari :') ||
      norm.includes('try karsiligi') ||
      norm.includes('karsiligi :') ||
      /^toplam\b/.test(norm) ||
      /^yapikredi\b/.test(norm)
    ) {
      continue;
    }

    // Check installment detail sub-line: "1.383,19 TL'lik işlemin 4 / 6 taksidi"
    const instSub = CARD_INSTALLMENT_SUBLINE_REGEX.exec(line);
    if (instSub) {
      const prevRow = rows[rows.length - 1];
      if (prevRow) {
        const idx = instSub[2];
        const total = instSub[3];
        if (!prevRow.description.includes('taksit')) {
          prevRow.description = `${prevRow.description} (${idx}/${total} taksit)`;
        }
        // Align installment billing date into the statement's dominant billing month
        if (dominantMonth && prevRow.date.slice(0, 7) !== dominantMonth) {
          const day = prevRow.date.slice(8, 10) || '15';
          prevRow.date = `${dominantMonth}-${day}`;
        }
      }
      continue;
    }

    // Standard card row: [optional contactless noise] DD Ay YYYY  MERCHANT  230,00 [optional kalan / puan]
    const dateMatch = CARD_DATE_REGEX.exec(line);
    if (!dateMatch) continue;

    const dateStr = parseTurkishDate(`${dateMatch[1]} ${dateMatch[2]} ${dateMatch[3]}`) ?? getTodayISO();
    const afterDateIdx = (dateMatch.index ?? 0) + dateMatch[0].length;
    const afterDate = line.slice(afterDateIdx).trim();

    const decMatches = Array.from(afterDate.matchAll(decimalRegex));
    if (decMatches.length === 0) continue;

    // Leftmost decimal amount is ALWAYS Tutar(TL); second decimal (if any) is Kalan Tutar
    const amountRaw = decMatches[0][1];
    const parsedAmt = parseTurkishAmount(amountRaw);
    if (!parsedAmt || parsedAmt.amount <= 0) continue;

    const merchantEndIdx = decMatches[0].index ?? afterDate.length;
    const rawMerchant = afterDate.slice(0, merchantEndIdx).trim();
    const cleanMerchant = cleanCardMerchantName(rawMerchant);
    if (cleanMerchant.length < 2) continue;

    rows.push(
      buildDraftRow({
        date: dateStr,
        description: cleanMerchant,
        amount: parsedAmt.amount,
        kindHint: parsedAmt.explicitMinus ? 'income' : 'expense',
        defaultPaymentMethodId,
        categories,
        existingExpenses,
        existingIncomes,
        seenFingerprints,
        installmentTotal: 1,
        rawText: line,
      })
    );
  }

  return rows;
}
