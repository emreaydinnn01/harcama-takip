import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { Category, Expense, ImportDraftRow, Income } from '../../types/finance';
import { extractTransactionsFromFreeText } from './parsingUtils';
import {
  isYapiKrediAccountStatement,
  isYapiKrediCardStatement,
  parseYapiKrediAccountStatement,
  parseYapiKrediCardStatement,
} from './yapiKrediParser';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PositionedText {
  x: number;
  y: number;
  str: string;
}

/**
 * Extracts text from a local PDF bank statement entirely in the browser,
 * reconstructing visual table rows by grouping items with similar Y coordinates.
 */
export async function parsePdfStatement(
  file: File,
  defaultPaymentMethodId: string,
  categories: Category[],
  existingExpenses: Expense[],
  existingIncomes: Income[]
): Promise<{ rows: ImportDraftRow[]; rawText: string }> {
  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;

  const allLines: string[] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();

    const items: PositionedText[] = [];
    for (const item of content.items) {
      if ('str' in item && item.str.trim()) {
        const tx = item.transform;
        items.push({
          x: tx[4],
          y: tx[5],
          str: item.str.trim(),
        });
      }
    }

    // Group items into visual rows (tolerance ~4pt)
    const buckets: { y: number; items: PositionedText[] }[] = [];
    for (const it of items) {
      const bucket = buckets.find((b) => Math.abs(b.y - it.y) <= 4);
      if (bucket) {
        bucket.items.push(it);
      } else {
        buckets.push({ y: it.y, items: [it] });
      }
    }

    // Sort top-to-bottom (higher Y first in PDF coordinates) and left-to-right
    buckets.sort((a, b) => b.y - a.y);
    for (const b of buckets) {
      b.items.sort((a, c) => a.x - c.x);
      const line = b.items.map((i) => i.str).join(' ');
      if (line.trim()) allLines.push(line.trim());
    }
  }

  const rawText = allLines.join('\n');

  // Auto-dispatch to specialized Yapı Kredi parsers when detected
  let rows: ImportDraftRow[];
  if (isYapiKrediAccountStatement(rawText)) {
    rows = parseYapiKrediAccountStatement(
      rawText,
      defaultPaymentMethodId,
      categories,
      existingExpenses,
      existingIncomes
    );
  } else if (isYapiKrediCardStatement(rawText)) {
    rows = parseYapiKrediCardStatement(
      rawText,
      defaultPaymentMethodId,
      categories,
      existingExpenses,
      existingIncomes
    );
  } else {
    rows = extractTransactionsFromFreeText(
      rawText,
      defaultPaymentMethodId,
      categories,
      existingExpenses,
      existingIncomes,
      { assumeExpenseWhenUnsigned: false }
    );
  }

  return { rows, rawText };
}
