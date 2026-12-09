import React, { useMemo, useState } from 'react';
import { Layers, Plus, Repeat, Search, Trash2, X } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { categorizeDescription } from '../../services/importers/categorizer';
import type { NavigationTab } from '../../types/finance';
import {
  buildDateInMonth,
  formatCurrency,
  formatDisplayDate,
  getMonthKey,
  getTodayISO,
} from '../../utils/formatters';

interface ExpensesViewProps {
  onNavigate: (tab: NavigationTab) => void;
}

const SOURCE_LABELS: Record<string, string> = {
  manual: 'Manuel',
  statement: 'Ekstre',
  ocr: 'OCR',
  subscription: 'Abonelik',
  paste: 'Toplu giriş',
};

export const ExpensesView: React.FC<ExpensesViewProps> = ({ onNavigate }) => {
  const {
    summary,
    categories,
    paymentMethods,
    selectedMonth,
    settings,
    addExpense,
    updateExpense,
    deleteExpense,
    deleteInstallmentGroup,
  } = useFinance();

  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState('all');
  const [filterPm, setFilterPm] = useState('all');
  const [showAddModal, setShowAddModal] = useState(false);

  const today = getTodayISO();
  const defaultDate =
    getMonthKey(today) === selectedMonth ? today : buildDateInMonth(selectedMonth, 15);
  const [formDate, setFormDate] = useState(defaultDate);
  const [formDesc, setFormDesc] = useState('');
  const [formAmount, setFormAmount] = useState('');
  const [formCat, setFormCat] = useState('');
  const [formPm, setFormPm] = useState(paymentMethods[0]?.id ?? 'bank_card');
  const [formInstallments, setFormInstallments] = useState(1);
  const [formNotes, setFormNotes] = useState('');

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const pmMap = useMemo(() => new Map(paymentMethods.map((p) => [p.id, p])), [paymentMethods]);

  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('tr-TR');
    return summary.scopedExpenses.filter((e) => {
      if (filterCat !== 'all' && e.categoryId !== filterCat) return false;
      if (filterPm !== 'all' && e.paymentMethodId !== filterPm) return false;
      if (q && !e.description.toLocaleLowerCase('tr-TR').includes(q)) return false;
      return true;
    });
  }, [summary.scopedExpenses, search, filterCat, filterPm]);

  const filteredTotal = useMemo(() => filtered.reduce((s, e) => s + e.amount, 0), [filtered]);

  const detectedAutoCat = useMemo(
    () => categorizeDescription(formDesc, categories),
    [formDesc, categories]
  );

  const handleOpenAdd = () => {
    setFormDate(
      getMonthKey(getTodayISO()) === selectedMonth
        ? getTodayISO()
        : buildDateInMonth(selectedMonth, 15)
    );
    setFormDesc('');
    setFormAmount('');
    setFormCat('');
    setFormPm(paymentMethods[0]?.id ?? 'bank_card');
    setFormInstallments(1);
    setFormNotes('');
    setShowAddModal(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = parseFloat(formAmount.replace(',', '.'));
    if (!formDesc.trim() || !Number.isFinite(numeric) || numeric <= 0) return;

    await addExpense({
      date: formDate,
      amount: numeric,
      description: formDesc.trim(),
      categoryId: formCat || detectedAutoCat,
      paymentMethodId: formPm,
      source: 'manual',
      installmentTotal: formInstallments,
      notes: formNotes,
    });
    setShowAddModal(false);
  };

  const parsedModalAmount = parseFloat(formAmount.replace(',', '.'));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-semibold text-ink">Harcamalar</h1>
          <p className="text-xs text-muted mt-1">
            Seçili ayda <span className="mono-fig text-ink font-medium">{filtered.length}</span> işlem, toplam{' '}
            <strong className="mono-fig text-ink">{formatCurrency(filteredTotal, settings.currency)}</strong>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('import')}
            className="btn"
          >
            Ekstre veya OCR yükle
          </button>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="btn btn--primary"
          >
            <Plus className="w-4 h-4" />
            <span>Yeni harcama</span>
          </button>
        </div>
      </div>

      {/* Inline Filter Row */}
      <div className="sheet-panel p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="relative">
          <Search
            aria-hidden="true"
            className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          />
          <input
            type="text"
            name="expense_search"
            aria-label="Harcama ara"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Harcama ara (Migros, kahve…)"
            className="field-input w-full pl-9"
          />
        </div>

        <select
          name="filter_category"
          aria-label="Kategori filtresi"
          value={filterCat}
          onChange={(e) => setFilterCat(e.target.value)}
          className="field-input w-full"
        >
          <option value="all">Tüm kategoriler</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          name="filter_payment_method"
          aria-label="Ödeme yöntemi filtresi"
          value={filterPm}
          onChange={(e) => setFilterPm(e.target.value)}
          className="field-input w-full"
        >
          <option value="all">Tüm kartlar ve yöntemler</option>
          {paymentMethods.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      {/* Ruled Expense Ledger Table */}
      <div className="bg-paper-2 rounded-[var(--radius-card)] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted border border-rule rounded-[var(--radius-card)]">
            Filtrelere uygun harcama bulunamadı.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="ledger-table text-sm">
              <thead>
                <tr>
                  <th>Tarih</th>
                  <th>Açıklama</th>
                  <th>Kategori</th>
                  <th>Ödeme yöntemi</th>
                  <th className="text-right">Tutar</th>
                  <th className="text-right">İşlem</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((exp) => {
                  const cat = catMap.get(exp.categoryId);
                  const pm = pmMap.get(exp.paymentMethodId);
                  return (
                    <tr key={exp.id}>
                      <td className="mono-fig whitespace-nowrap text-xs text-muted">
                        {formatDisplayDate(exp.date)}
                      </td>
                      <td>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium text-ink">{exp.description}</span>
                          {exp.isProjectedSubscription && (
                            <span className="chip chip--neutral">
                              <Repeat className="w-3 h-3" />
                              Abonelik
                            </span>
                          )}
                          {exp.installmentTotal && exp.installmentTotal > 1 && (
                            <span
                              className="chip chip--warn"
                              title={`Toplam alışveriş: ${formatCurrency(exp.totalPurchaseAmount ?? exp.amount * exp.installmentTotal, settings.currency)}`}
                            >
                              <Layers className="w-3 h-3" />
                              {exp.installmentIndex}/{exp.installmentTotal} taksit
                            </span>
                          )}
                          {!exp.isProjectedSubscription && (
                            <span className="chip chip--neutral">
                              {SOURCE_LABELS[exp.source] ?? exp.source}
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        {exp.isProjectedSubscription ? (
                          <span className="text-xs font-medium text-ink-2">
                            {cat?.name ?? 'Abonelikler'}
                          </span>
                        ) : (
                          <select
                            aria-label={`${exp.description} kategorisi`}
                            value={exp.categoryId}
                            onChange={(e) =>
                              updateExpense({
                                ...exp,
                                categoryId: e.target.value,
                              })
                            }
                            className="field-input py-1 min-h-[32px] text-xs"
                          >
                            {categories.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        )}
                      </td>
                      <td className="whitespace-nowrap">
                        <span className="inline-flex items-center gap-2 text-xs text-ink-2">
                          <span>{pm?.name ?? 'Kart'}</span>
                          {!exp.isDeductedFromPersonal && (
                            <span className="chip chip--water">Aile</span>
                          )}
                        </span>
                      </td>
                      <td className="mono-fig text-right font-medium text-ink whitespace-nowrap">
                        {formatCurrency(exp.amount, settings.currency)}
                      </td>
                      <td className="text-right whitespace-nowrap">
                        {exp.isProjectedSubscription ? (
                          <button
                            type="button"
                            onClick={() => onNavigate('subscriptions')}
                            className="text-xs text-ink underline underline-offset-4 bg-transparent border-0 p-0 cursor-pointer"
                          >
                            Abonelikten yönet
                          </button>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            {exp.installmentGroupId && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (
                                    confirm(
                                      `Bu alışverişin tüm (${exp.installmentTotal}) taksitlerini silmek istiyor musun?`
                                    )
                                  ) {
                                    deleteInstallmentGroup(exp.installmentGroupId!);
                                  }
                                }}
                                className="btn btn--sm btn--ghost"
                                title="Tüm taksitleri sil"
                              >
                                Tüm taksitler
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => deleteExpense(exp.id)}
                              className="btn btn--sm btn--ghost btn--icon text-muted hover:text-error"
                              aria-label={`${exp.description} harcamasını sil`}
                              title="Harcamayı sil"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Expense Dialog */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-[var(--z-modal)] modal-scrim flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-expense-title"
        >
          <div className="w-full max-w-lg entry-ledger p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 id="add-expense-title" className="text-lg font-display font-semibold text-ink">
                Yeni harcama ekle
              </h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="btn btn--ghost btn--icon"
                aria-label="Kapat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="exp-date" className="block text-xs font-medium text-muted mb-1">
                    Tarih
                  </label>
                  <input
                    id="exp-date"
                    type="date"
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="field-input field-input--mono w-full"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="exp-amount" className="block text-xs font-medium text-muted mb-1">
                    Toplam tutar (₺)
                  </label>
                  <input
                    id="exp-amount"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0.01"
                    value={formAmount}
                    onChange={(e) => setFormAmount(e.target.value)}
                    placeholder="0,00"
                    className="field-input field-input--mono w-full"
                    required
                  />
                </div>
              </div>

              <div>
                <label htmlFor="exp-desc" className="block text-xs font-medium text-muted mb-1">
                  Açıklama
                </label>
                <input
                  id="exp-desc"
                  type="text"
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  placeholder="Migros, Trendyol kışlık mont, kahve…"
                  className="field-input w-full"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="exp-pm" className="block text-xs font-medium text-muted mb-1">
                    Ödeme yöntemi
                  </label>
                  <select
                    id="exp-pm"
                    value={formPm}
                    onChange={(e) => setFormPm(e.target.value)}
                    className="field-input w-full"
                  >
                    {paymentMethods.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} {!p.deductsFromPersonalBudget ? '(Aile)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="exp-cat" className="block text-xs font-medium text-muted mb-1">
                    Kategori (boşsa otomatik)
                  </label>
                  <select
                    id="exp-cat"
                    value={formCat}
                    onChange={(e) => setFormCat(e.target.value)}
                    className="field-input w-full"
                  >
                    <option value="">
                      Otomatik ({catMap.get(detectedAutoCat)?.name ?? 'Diğer'})
                    </option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="exp-inst" className="block text-xs font-medium text-muted mb-1">
                    Taksit sayısı
                  </label>
                  <select
                    id="exp-inst"
                    value={formInstallments}
                    onChange={(e) => setFormInstallments(Number(e.target.value))}
                    className="field-input w-full"
                  >
                    {[1, 2, 3, 4, 5, 6, 9, 12].map((n) => (
                      <option key={n} value={n}>
                        {n === 1 ? 'Tek çekim (peşin)' : `${n} taksit (aylara böl)`}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="exp-notes" className="block text-xs font-medium text-muted mb-1">
                    Not (opsiyonel)
                  </label>
                  <input
                    id="exp-notes"
                    type="text"
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    placeholder="Kısa not…"
                    className="field-input w-full"
                  />
                </div>
              </div>

              {formInstallments > 1 && Number.isFinite(parsedModalAmount) && parsedModalAmount > 0 && (
                <div className="p-3 rounded-[var(--radius-pill)] bg-warn-soft text-ink text-xs">
                  <strong>{formInstallments} aya bölünecek:</strong> Her ay yaklaşık{' '}
                  <strong className="mono-fig">
                    {formatCurrency(parsedModalAmount / formInstallments, settings.currency)}
                  </strong>{' '}
                  olarak ilgili aylara otomatik yansır.
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="btn"
                >
                  İptal
                </button>
                <button type="submit" className="btn btn--primary">
                  Kaydet
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
