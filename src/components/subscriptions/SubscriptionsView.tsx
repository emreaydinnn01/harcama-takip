import React, { useMemo, useState } from 'react';
import { Calendar, PauseCircle, PlayCircle, Plus, Repeat, Trash2, X } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import type { Subscription } from '../../types/finance';
import { createId, formatCurrency, getTodayISO } from '../../utils/formatters';

export const SubscriptionsView: React.FC = () => {
  const { subscriptions, categories, paymentMethods, settings, saveSubscription, deleteSubscription } =
    useFinance();

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Subscription | null>(null);

  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [billingDay, setBillingDay] = useState('1');
  const [categoryId, setCategoryId] = useState('subscriptions');
  const [paymentMethodId, setPaymentMethodId] = useState(paymentMethods[0]?.id ?? 'bank_card');
  const [notes, setNotes] = useState('');

  const pmMap = useMemo(() => new Map(paymentMethods.map((p) => [p.id, p])), [paymentMethods]);
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const stats = useMemo(() => {
    let monthlyTotal = 0;
    let personalMonthly = 0;
    let familyMonthly = 0;
    let activeCount = 0;

    for (const sub of subscriptions) {
      if (!sub.active) continue;
      activeCount++;
      const monthlyEq = sub.billingCycle === 'yearly' ? sub.amount / 12 : sub.amount;
      monthlyTotal += monthlyEq;
      const isPersonal = pmMap.get(sub.paymentMethodId)?.deductsFromPersonalBudget ?? true;
      if (isPersonal) personalMonthly += monthlyEq;
      else familyMonthly += monthlyEq;
    }

    return {
      monthlyTotal,
      yearlyTotal: monthlyTotal * 12,
      personalMonthly,
      familyMonthly,
      activeCount,
    };
  }, [subscriptions, pmMap]);

  const openAdd = () => {
    setEditing(null);
    setName('');
    setAmount('');
    setBillingCycle('monthly');
    setBillingDay(String(new Date().getDate()));
    setCategoryId('subscriptions');
    setPaymentMethodId(paymentMethods[0]?.id ?? 'bank_card');
    setNotes('');
    setShowModal(true);
  };

  const openEdit = (sub: Subscription) => {
    setEditing(sub);
    setName(sub.name);
    setAmount(String(sub.amount));
    setBillingCycle(sub.billingCycle);
    setBillingDay(String(sub.billingDay));
    setCategoryId(sub.categoryId);
    setPaymentMethodId(sub.paymentMethodId);
    setNotes(sub.notes ?? '');
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(amount.replace(',', '.'));
    if (!name.trim() || !Number.isFinite(num) || num <= 0) return;

    const payload: Subscription = {
      id: editing?.id ?? createId('sub'),
      name: name.trim(),
      amount: num,
      billingCycle,
      billingDay: Math.max(1, Math.min(31, Number(billingDay) || 1)),
      categoryId,
      paymentMethodId,
      active: editing?.active ?? true,
      startDate: editing?.startDate ?? getTodayISO(),
      notes: notes.trim() || undefined,
    };

    await saveSubscription(payload);
    setShowModal(false);
  };

  const todayDay = new Date().getDate();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-semibold text-ink">Abonelikler ve sabit ödemeler</h1>
          <p className="text-xs text-muted mt-1">
            Aktif aboneliklerin her ay otomatik olarak harcamalarına ve grafiklerine yansır.
          </p>
        </div>
        <button type="button" onClick={openAdd} className="btn btn--primary">
          <Plus className="w-4 h-4" />
          <span>Yeni abonelik</span>
        </button>
      </div>

      {/* Ruled KPI Strip */}
      <section className="border-t border-b border-ink bg-paper-2 grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-rule">
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-muted">Aylık sabit yük (toplam)</div>
          <div className="mono-fig text-2xl font-semibold text-ink mt-1">
            {formatCurrency(stats.monthlyTotal, settings.currency)}
          </div>
          <div className="text-xs text-muted mt-1">{stats.activeCount} aktif abonelik</div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-muted">Kendi bütçen / aile ve ek kart</div>
          <div className="mono-fig flex items-baseline gap-2 mt-1">
            <span className="text-xl font-semibold text-ink">
              {formatCurrency(stats.personalMonthly, settings.currency)}
            </span>
            <span className="text-xs text-muted">/</span>
            <span className="text-base font-medium text-water">
              {formatCurrency(stats.familyMonthly, settings.currency)}
            </span>
          </div>
          <div className="text-xs text-muted mt-1">Kendi kartından / aile ödemesi</div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-muted">Yıllık toplam maliyet</div>
          <div className="mono-fig text-2xl font-semibold text-ink mt-1">
            {formatCurrency(stats.yearlyTotal, settings.currency)}
          </div>
          <div className="text-xs text-muted mt-1">12 aylık sabit projeksiyon</div>
        </div>
      </section>

      {/* Subscription Table (tables before cards per app-screen guide) */}
      {subscriptions.length === 0 ? (
        <div className="sheet-panel p-10 text-center space-y-2">
          <Repeat className="w-7 h-7 text-muted mx-auto" />
          <div className="text-sm font-medium text-ink">Henüz abonelik eklemedin</div>
          <p className="text-xs text-muted">
            Spotify, YouTube, internet faturası, spor salonu veya kira gibi düzenli ödemelerini ekleyerek aylık sabit giderlerini takip et.
          </p>
        </div>
      ) : (
        <div className="bg-paper-2 rounded-[var(--radius-card)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="ledger-table text-sm">
              <thead>
                <tr>
                  <th>Abonelik</th>
                  <th>Kategori</th>
                  <th>Ödeme yöntemi</th>
                  <th>Yenileme günü</th>
                  <th className="text-right">Tutar</th>
                  <th className="text-right">İşlem</th>
                </tr>
              </thead>
              <tbody>
                {subscriptions
                  .slice()
                  .sort((a, b) => Number(b.active) - Number(a.active) || a.billingDay - b.billingDay)
                  .map((sub) => {
                    const pm = pmMap.get(sub.paymentMethodId);
                    const cat = catMap.get(sub.categoryId);
                    const daysUntil =
                      sub.billingDay >= todayDay
                        ? sub.billingDay - todayDay
                        : 30 - todayDay + sub.billingDay;

                    return (
                      <tr key={sub.id} className={!sub.active ? 'opacity-55' : ''}>
                        <td>
                          <div className="font-medium text-ink">{sub.name}</div>
                          {sub.notes && <div className="text-xs text-muted mt-0.5">{sub.notes}</div>}
                        </td>
                        <td className="text-xs text-ink-2">{cat?.name ?? 'Abonelik'}</td>
                        <td>
                          <span className={pm?.deductsFromPersonalBudget ? 'chip chip--neutral' : 'chip chip--water'}>
                            {pm?.name ?? 'Kart'}
                          </span>
                        </td>
                        <td className="text-xs text-ink-2 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 mono-fig">
                            <Calendar className="w-3.5 h-3.5 text-muted" />
                            Ayın {sub.billingDay}. günü
                            {sub.active && (
                              <span className="text-muted">
                                ({daysUntil === 0 ? 'bugün' : `${daysUntil} gün`})
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="mono-fig text-right font-semibold text-ink whitespace-nowrap">
                          {formatCurrency(sub.amount, settings.currency)}
                          <span className="text-xs font-normal text-muted">
                            {sub.billingCycle === 'monthly' ? ' / ay' : ' / yıl'}
                          </span>
                        </td>
                        <td className="text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(sub)}
                              className="btn btn--sm btn--ghost"
                            >
                              Düzenle
                            </button>
                            <button
                              type="button"
                              onClick={() => saveSubscription({ ...sub, active: !sub.active })}
                              className="btn btn--sm btn--ghost btn--icon"
                              aria-label={sub.active ? 'Duraklat' : 'Aktifleştir'}
                              title={sub.active ? 'Duraklat' : 'Aktifleştir'}
                            >
                              {sub.active ? (
                                <PauseCircle className="w-4 h-4" />
                              ) : (
                                <PlayCircle className="w-4 h-4" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteSubscription(sub.id)}
                              className="btn btn--sm btn--ghost btn--icon text-muted hover:text-error"
                              aria-label={`${sub.name} aboneliğini sil`}
                              title="Aboneliği sil"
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

      {/* Add/Edit Dialog */}
      {showModal && (
        <div
          className="fixed inset-0 z-[var(--z-modal)] modal-scrim flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sub-dialog-title"
        >
          <div className="w-full max-w-lg entry-ledger p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 id="sub-dialog-title" className="text-lg font-display font-semibold text-ink">
                {editing ? 'Aboneliği düzenle' : 'Yeni abonelik ekle'}
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="btn btn--ghost btn--icon"
                aria-label="Kapat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label htmlFor="sub-name" className="block text-xs font-medium text-muted mb-1">
                  Abonelik veya sabit ödeme adı
                </label>
                <input
                  id="sub-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Spotify, Netflix, kira, internet faturası…"
                  className="field-input w-full"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="sub-amount" className="block text-xs font-medium text-muted mb-1">
                    Tutar (₺)
                  </label>
                  <input
                    id="sub-amount"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="field-input field-input--mono w-full"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="sub-cycle" className="block text-xs font-medium text-muted mb-1">
                    Periyot
                  </label>
                  <select
                    id="sub-cycle"
                    value={billingCycle}
                    onChange={(e) => setBillingCycle(e.target.value as 'monthly' | 'yearly')}
                    className="field-input w-full"
                  >
                    <option value="monthly">Aylık</option>
                    <option value="yearly">Yıllık</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="sub-day" className="block text-xs font-medium text-muted mb-1">
                    Ödeme günü
                  </label>
                  <input
                    id="sub-day"
                    type="number"
                    min="1"
                    max="31"
                    value={billingDay}
                    onChange={(e) => setBillingDay(e.target.value)}
                    className="field-input field-input--mono w-full"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="sub-pm" className="block text-xs font-medium text-muted mb-1">
                    Hangi karttan ödeniyor?
                  </label>
                  <select
                    id="sub-pm"
                    value={paymentMethodId}
                    onChange={(e) => setPaymentMethodId(e.target.value)}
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
                  <label htmlFor="sub-cat" className="block text-xs font-medium text-muted mb-1">
                    Kategori
                  </label>
                  <select
                    id="sub-cat"
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="field-input w-full"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="sub-notes" className="block text-xs font-medium text-muted mb-1">
                  Not (opsiyonel)
                </label>
                <input
                  id="sub-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Kısa not…"
                  className="field-input w-full"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="btn">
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
