import React, { useMemo, useState } from 'react';
import { PauseCircle, PlayCircle, Plus, Trash2 } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { guessIncomeSource } from '../../services/importers/categorizer';
import { parseNaturalIncomeLine } from '../../services/importers/parsingUtils';
import {
  buildDateInMonth,
  createId,
  formatCurrency,
  formatDisplayDate,
  formatMonthLabel,
  getMonthKey,
  getTodayISO,
} from '../../utils/formatters';

export const IncomesView: React.FC = () => {
  const { incomes, summary, selectedMonth, settings, saveIncome, deleteIncome } = useFinance();

  const [quickInput, setQuickInput] = useState('');
  const [repeatMonthly, setRepeatMonthly] = useState(false);

  const today = getTodayISO();
  const defaultDate =
    getMonthKey(today) === selectedMonth ? today : buildDateInMonth(selectedMonth, 15);

  const parsedPreview = useMemo(
    () => parseNaturalIncomeLine(quickInput, defaultDate),
    [quickInput, defaultDate]
  );

  // Unified list: recurring entries + one-time entries for selected month, plus older entries below
  const selectedMonthEntries = useMemo(
    () => summary.effectiveIncomes,
    [summary.effectiveIncomes]
  );

  const recurringEntries = useMemo(
    () => incomes.filter((i) => i.isRecurring),
    [incomes]
  );

  const otherMonthsEntries = useMemo(
    () =>
      incomes
        .filter((i) => !i.isRecurring && getMonthKey(i.date) !== selectedMonth)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [incomes, selectedMonth]
  );

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsedPreview) return;

    const day = Number(parsedPreview.date.split('-')[2]) || 1;
    await saveIncome({
      id: createId('inc'),
      title: parsedPreview.title,
      amount: parsedPreview.amount,
      sourceType: guessIncomeSource(parsedPreview.title),
      isRecurring: repeatMonthly,
      dayOfMonth: repeatMonthly ? day : undefined,
      date: parsedPreview.date,
      active: true,
    });

    setQuickInput('');
    setRepeatMonthly(false);
  };

  // Resolve real persisted income record for deleting/toggling
  const findPersistedId = (effectiveId: string, isProjected?: boolean): string => {
    if (!isProjected) return effectiveId;
    const match = recurringEntries.find((r) => effectiveId.startsWith(`inc_proj_${r.id}_`));
    return match?.id ?? effectiveId;
  };

  return (
    <div className="space-y-6">
      {/* Header & Single Total */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-semibold text-ink">Hesaba gelen para</h1>
          <p className="text-xs text-muted mt-1">
            Banka ekstresinden gelen havaleler otomatik eklenir; nakit veya ek girişleri aşağıya tek satırda yazıp Enter’a basman yeterli.
          </p>
        </div>

        <div className="text-right">
          <div className="text-xs text-muted">{formatMonthLabel(selectedMonth)} toplamı</div>
          <div className="mono-fig text-2xl font-semibold text-green">
            +{formatCurrency(summary.totalPersonalIncome, settings.currency)}
          </div>
        </div>
      </div>

      {/* Single-Line Smart Natural Input (OCR-like effortless entry) */}
      <form onSubmit={handleQuickAdd} className="sheet-panel p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
          <input
            type="text"
            name="quick_income_line"
            aria-label="Gelen para veya nakit girişi"
            value={quickInput}
            onChange={(e) => setQuickInput(e.target.value)}
            placeholder="Örn: Maaş 28000, 05.11 freelance 4.5k veya nakit 1000…"
            className="field-input flex-1"
            required
          />

          <label className="inline-flex items-center gap-2 text-xs text-ink-2 px-2 whitespace-nowrap cursor-pointer">
            <input
              type="checkbox"
              checked={repeatMonthly}
              onChange={(e) => setRepeatMonthly(e.target.checked)}
            />
            <span>Her ay tekrarla</span>
          </label>

          <button
            type="submit"
            disabled={!parsedPreview}
            className="btn btn--primary"
          >
            <Plus className="w-4 h-4" />
            <span>Ekle</span>
          </button>
        </div>

        {/* Live Parse Preview */}
        {quickInput.trim() && (
          <div className="text-xs flex flex-wrap items-center gap-3">
            {parsedPreview ? (
              <>
                <span className="chip chip--green">Anlaşıldı</span>
                <span className="text-ink font-medium">{parsedPreview.title}</span>
                <span className="mono-fig font-semibold text-green">
                  +{formatCurrency(parsedPreview.amount, settings.currency)}
                </span>
                <span className="mono-fig text-muted">
                  {formatDisplayDate(parsedPreview.date)}
                </span>
                {repeatMonthly && <span className="chip chip--neutral">Her ay tekrarlanır</span>}
              </>
            ) : (
              <span className="text-muted">
                Bir tutar yaz (örnek: 1000, 500 tl veya 2.5k), açıklama ve tarihi otomatik ayırırım.
              </span>
            )}
          </div>
        )}
      </form>

      {/* Selected Month Unified Table */}
      <section className="space-y-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-base font-display font-semibold text-ink">
            {formatMonthLabel(selectedMonth)} girişleri ({selectedMonthEntries.length})
          </h2>
        </div>

        {selectedMonthEntries.length === 0 ? (
          <div className="sheet-panel p-8 text-center text-sm text-muted">
            Bu ay için kayıtlı para girişi yok. Banka ekstreni yükleyebilir veya yukarıdan nakit girişi yazabilirsin.
          </div>
        ) : (
          <div className="bg-paper-2 rounded-[var(--radius-card)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="ledger-table text-sm">
                <thead>
                  <tr>
                    <th>Tarih</th>
                    <th>Açıklama</th>
                    <th>Tür</th>
                    <th className="text-right">Tutar</th>
                    <th className="text-right">İşlem</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedMonthEntries.map((inc) => {
                    const realId = findPersistedId(inc.id, inc.isProjectedRecurring);
                    const persistedRecurring = inc.isProjectedRecurring
                      ? recurringEntries.find((r) => r.id === realId)
                      : null;

                    return (
                      <tr key={inc.id}>
                        <td className="mono-fig text-xs text-muted whitespace-nowrap">
                          {formatDisplayDate(inc.date)}
                        </td>
                        <td className="font-medium text-ink">{inc.title}</td>
                        <td>
                          {inc.isRecurring ? (
                            <span className="chip chip--green">Her ay sabit</span>
                          ) : inc.fingerprint ? (
                            <span className="chip chip--neutral">Ekstre</span>
                          ) : (
                            <span className="chip chip--accent">Nakit / elle</span>
                          )}
                        </td>
                        <td className="mono-fig text-right font-semibold text-green whitespace-nowrap">
                          +{formatCurrency(inc.amount, settings.currency)}
                        </td>
                        <td className="text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {persistedRecurring && (
                              <button
                                type="button"
                                onClick={() =>
                                  saveIncome({
                                    ...persistedRecurring,
                                    active: !persistedRecurring.active,
                                  })
                                }
                                className="btn btn--ghost btn--sm btn--icon"
                                aria-label="Duraklat"
                                title="Tekrarı duraklat"
                              >
                                <PauseCircle className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => deleteIncome(realId)}
                              className="btn btn--ghost btn--sm btn--icon text-muted hover:text-error"
                              aria-label={`${inc.title} girişini sil`}
                              title="Sil"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Paused Recurring Entries (if any) */}
      {recurringEntries.some((r) => !r.active) && (
        <section className="space-y-2">
          <h2 className="text-sm font-display font-semibold text-muted">Duraklatılmış sabit girişler</h2>
          <div className="sheet-panel p-3 ruled-list">
            {recurringEntries
              .filter((r) => !r.active)
              .map((r) => (
                <div key={r.id} className="py-2 flex items-center justify-between gap-3 text-xs opacity-70">
                  <span className="font-medium text-ink">{r.title}</span>
                  <div className="flex items-center gap-2">
                    <span className="mono-fig text-ink">{formatCurrency(r.amount, settings.currency)}</span>
                    <button
                      type="button"
                      onClick={() => saveIncome({ ...r, active: true })}
                      className="btn btn--ghost btn--sm btn--icon"
                      aria-label="Aktifleştir"
                      title="Aktifleştir"
                    >
                      <PlayCircle className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteIncome(r.id)}
                      className="btn btn--ghost btn--sm btn--icon text-muted hover:text-error"
                      aria-label="Sil"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </section>
      )}

      {/* Other Months History (compact) */}
      {otherMonthsEntries.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-display font-semibold text-muted">
            Diğer aylardaki girişler ({otherMonthsEntries.length})
          </h2>
          <div className="sheet-panel p-3 ruled-list">
            {otherMonthsEntries.slice(0, 8).map((inc) => (
              <div key={inc.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="mono-fig text-muted shrink-0">{formatDisplayDate(inc.date)}</span>
                  <span className="font-medium text-ink truncate">{inc.title}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="mono-fig font-medium text-green">
                    +{formatCurrency(inc.amount, settings.currency)}
                  </span>
                  <button
                    type="button"
                    onClick={() => deleteIncome(inc.id)}
                    className="btn btn--ghost btn--sm btn--icon text-muted hover:text-error"
                    aria-label={`${inc.title} girişini sil`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
