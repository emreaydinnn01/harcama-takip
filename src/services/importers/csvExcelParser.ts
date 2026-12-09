import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import type { Category, Expense, ImportDraftRow, Income } from '../../types/finance';
import { getTodayISO, normalizeText } from '../../utils/formatters';
import { buildDraftRow, parseTurkishAmount, parseTurkishDate } from './parsingUtils';

export interface ColumnMapping {
  dateCol: string;
  descCol: string;
  amountCol: string;
}

export interface TabularParseResult {
  headers: string[];
  rawRows: Record<string, unknown>[];
  suggestedMapping: ColumnMapping;
}

function detectSuggestedMapping(headers: string[]): ColumnMapping {
  const findCol = (patterns: string[], fallbackIndex: number) => {
    for (const h of headers) {
      const norm = normalizeText(h);
      if (patterns.some((p) => norm.includes(p))) return h;
    }
    return headers[fallbackIndex] ?? headers[0] ?? '';
  };

  return {
    dateCol: findCol(['tarih', 'date', 'islem tarih', 'valor', 'zaman'], 0),
    descCol: findCol(['aciklama', 'description', 'islem', 'detay', 'isyeri', 'merchant'], 1),
    amountCol: findCol(['tutar', 'amount', 'miktar', 'borc', 'harcama', 'bakiye'], 2),
  };
}

export async function parseCsvOrExcelFile(file: File): Promise<TabularParseResult> {
  const lower = file.name.toLowerCase();

  if (lower.endsWith('.csv') || lower.endsWith('.txt')) {
    const text = await file.text();
    const parsed = Papa.parse<Record<string, unknown>>(text, {
      header: true,
      skipEmptyLines: true,
      delimitersToGuess: [';', ',', '\t'],
    });
    const headers = parsed.meta.fields?.filter(Boolean) ?? [];
    const rawRows = parsed.data ?? [];
    return {
      headers,
      rawRows,
      suggestedMapping: detectSuggestedMapping(headers),
    };
  }

  // Excel (.xlsx / .xls)
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('Excel dosyasında okunabilir bir sayfa bulunamadı.');
  }
  const sheet = workbook.Sheets[firstSheetName];

  // Convert as 2D array first so we can skip bank info banner rows above the actual header!
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
  let headerRowIdx = 0;
  for (let i = 0; i < Math.min(matrix.length, 25); i++) {
    const row = matrix[i];
    if (!Array.isArray(row)) continue;
    const joined = normalizeText(row.map(String).join(' '));
    if (
      (joined.includes('tarih') || joined.includes('date')) &&
      (joined.includes('tutar') || joined.includes('aciklama') || joined.includes('amount'))
    ) {
      headerRowIdx = i;
      break;
    }
  }

  const headerRow = (matrix[headerRowIdx] ?? []).map((cell, idx) => {
    const label = String(cell ?? '').trim();
    return label || `Sütun ${idx + 1}`;
  });

  const rawRows: Record<string, unknown>[] = [];
  for (let i = headerRowIdx + 1; i < matrix.length; i++) {
    const row = matrix[i];
    if (!Array.isArray(row) || row.every((c) => String(c ?? '').trim() === '')) continue;
    const obj: Record<string, unknown> = {};
    headerRow.forEach((h, idx) => {
      obj[h] = row[idx] ?? '';
    });
    rawRows.push(obj);
  }

  return {
    headers: headerRow,
    rawRows,
    suggestedMapping: detectSuggestedMapping(headerRow),
  };
}

export function mapTabularRowsToDrafts(
  rawRows: Record<string, unknown>[],
  mapping: ColumnMapping,
  defaultPaymentMethodId: string,
  categories: Category[],
  existingExpenses: Expense[],
  existingIncomes: Income[]
): ImportDraftRow[] {
  const drafts: ImportDraftRow[] = [];
  const seenFingerprints = new Set<string>();

  for (const row of rawRows) {
    const rawDate = row[mapping.dateCol];
    const rawDesc = String(row[mapping.descCol] ?? '').trim();
    const rawAmount = row[mapping.amountCol];

    const parsedAmt = parseTurkishAmount(
      typeof rawAmount === 'number' ? rawAmount : String(rawAmount ?? '')
    );
    if (!parsedAmt || parsedAmt.amount <= 0) continue;

    const date = parseTurkishDate(rawDate) ?? getTodayISO();
    const desc = rawDesc || 'Banka İşlemi';

    // In Turkish debit card statements, positive amounts are inflows (burs/harçlık/iade), negative are expenses.
    const kindHint: 'expense' | 'income' = parsedAmt.explicitMinus
      ? 'expense'
      : parsedAmt.explicitPlus
        ? 'income'
        : 'expense';

    drafts.push(
      buildDraftRow({
        date,
        description: desc,
        amount: parsedAmt.amount,
        kindHint,
        defaultPaymentMethodId,
        categories,
        existingExpenses,
        existingIncomes,
        seenFingerprints,
      })
    );
  }

  return drafts;
}
