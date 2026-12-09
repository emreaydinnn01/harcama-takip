import { FALLBACK_CATEGORY_ID, TRANSFER_KEYWORDS } from '../../config/defaults';
import type { Category, Expense, Income, IncomeSourceType } from '../../types/finance';
import { buildTransactionFingerprint, normalizeText } from '../../utils/formatters';

export function categorizeDescription(description: string, categories: Category[]): string {
  const norm = normalizeText(description);
  if (!norm) return FALLBACK_CATEGORY_ID;

  for (const cat of categories) {
    if (cat.id === FALLBACK_CATEGORY_ID || !cat.keywords?.length) continue;
    for (const kw of cat.keywords) {
      const normKw = normalizeText(kw);
      if (normKw && norm.includes(normKw)) {
        return cat.id;
      }
    }
  }

  return FALLBACK_CATEGORY_ID;
}

export function guessIncomeSource(description: string): IncomeSourceType {
  const norm = normalizeText(description);
  if (norm.includes('burs') || norm.includes('kyk') || norm.includes('vakif') || norm.includes('genclik')) {
    return 'scholarship';
  }
  if (norm.includes('anne') || norm.includes('baba') || norm.includes('aile') || norm.includes('harclik')) {
    return 'family';
  }
  if (
    norm.includes('dayi') ||
    norm.includes('amca') ||
    norm.includes('teyze') ||
    norm.includes('hala') ||
    norm.includes('dede') ||
    norm.includes('hediye')
  ) {
    return 'relative';
  }
  if (norm.includes('maas') || norm.includes('staj') || norm.includes('freelance') || norm.includes('ucret')) {
    return 'work';
  }
  return 'other';
}

export function isLikelyTransferOrCardPayment(description: string): boolean {
  const norm = normalizeText(description);
  return TRANSFER_KEYWORDS.some((kw) => norm.includes(normalizeText(kw)));
}

export interface DuplicateCheckResult {
  isDuplicate: boolean;
  reason?: string;
}

export function checkDuplicateTransaction(
  date: string,
  amount: number,
  description: string,
  kind: 'expense' | 'income',
  existingExpenses: Expense[],
  existingIncomes: Income[],
  seenFingerprints?: Set<string>
): DuplicateCheckResult {
  const fp = buildTransactionFingerprint(date, amount, description);

  if (seenFingerprints && seenFingerprints.has(fp)) {
    return { isDuplicate: true, reason: 'Aynı dosya içinde mükerrer satır' };
  }

  const absAmount = Math.abs(amount);
  const normDesc = normalizeText(description);

  if (kind === 'expense') {
    for (const exp of existingExpenses) {
      if (exp.fingerprint && exp.fingerprint === fp) {
        return { isDuplicate: true, reason: 'Kayıtlı harcama ile birebir eşleşiyor' };
      }
      if (exp.date === date && Math.abs(exp.amount - absAmount) < 0.02) {
        const existingNorm = normalizeText(exp.description);
        if (
          existingNorm === normDesc ||
          (existingNorm.length >= 4 && (normDesc.includes(existingNorm) || existingNorm.includes(normDesc)))
        ) {
          return { isDuplicate: true, reason: `Aynı tarih ve tutarda mevcut: "${exp.description}"` };
        }
      }
    }
  } else {
    for (const inc of existingIncomes) {
      if (inc.fingerprint && inc.fingerprint === fp) {
        return { isDuplicate: true, reason: 'Kayıtlı gelir ile birebir eşleşiyor' };
      }
      if (!inc.isRecurring && inc.date === date && Math.abs(inc.amount - absAmount) < 0.02) {
        return { isDuplicate: true, reason: `Aynı tarih ve tutarda gelir mevcut: "${inc.title}"` };
      }
    }
  }

  return { isDuplicate: false };
}
