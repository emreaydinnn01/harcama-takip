import React from 'react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useFinance } from '../../context/FinanceContext';
import type { BudgetScope, NavigationTab } from '../../types/finance';
import { formatCompactCurrency, formatCurrency, formatMonthLabel } from '../../utils/formatters';
import { getSeriesToken } from '../common/ThemeClasses';
import { InvestmentAdvisorCard } from './InvestmentAdvisorCard';

interface DashboardViewProps {
  onNavigate: (tab: NavigationTab) => void;
}

const SCOPE_OPTIONS: { id: BudgetScope; label: string }[] = [
  { id: 'all', label: 'Tümü' },
  { id: 'personal', label: 'Kendi bütçem' },
  { id: 'family', label: 'Ek / ortak kart' },
];

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigate }) => {
  const { summary, trend, selectedMonth, settings, budgetScope, setBudgetScope } = useFinance();

  const subscriptionSharePct =
    summary.totalSpent > 0 ? ((summary.subscriptionsSpent / summary.totalSpent) * 100).toFixed(0) : '0';

  return (
    <div className="space-y-6">
      {/* Clean Page Header + Inline Scope Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-semibold text-ink">
            {formatMonthLabel(selectedMonth)} özeti
          </h1>
          <p className="text-xs text-muted mt-0.5">
            Ay sonu harcama, gelir ve kategori görünümü
          </p>
        </div>

        <div className="segmented" role="group" aria-label="Bütçe kapsamı">
          {SCOPE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              data-active={budgetScope === opt.id}
              onClick={() => setBudgetScope(opt.id)}
              className="segmented__btn"
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* 4 Clean Scannable Monthly Figures */}
      <section
        aria-label="Aylık özet rakamlar"
        className="border-t border-b border-ink bg-paper-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-rule"
      >
        <div className="p-4 sm:p-5 space-y-1">
          <span className="text-xs font-medium text-muted">
            {budgetScope === 'personal'
              ? 'Kendi cebinden harcama'
              : budgetScope === 'family'
                ? 'Ek / ortak kart harcaması'
                : 'Toplam harcama'}
          </span>
          <div className="mono-fig text-2xl font-semibold text-ink">
            {formatCurrency(summary.totalSpent, settings.currency)}
          </div>
          <div className="text-xs text-muted">
            {summary.monthOverMonthChangePct !== null ? (
              <span className={summary.monthOverMonthChangePct > 0 ? 'text-error' : 'text-green'}>
                {summary.monthOverMonthChangePct > 0 ? '+' : ''}
                %{summary.monthOverMonthChangePct.toFixed(1)} önceki aya göre
              </span>
            ) : (
              <span>Önceki ay kaydı yok</span>
            )}
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-1">
          <span className="text-xs font-medium text-muted">Kendi cebinden / gelen para</span>
          <div className="mono-fig text-2xl font-semibold text-ink">
            {formatCurrency(summary.personalSpent, settings.currency)}
          </div>
          <div className="text-xs text-muted mono-fig">
            Gelen para: <span className="text-green font-medium">{formatCurrency(summary.totalPersonalIncome, settings.currency)}</span>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-1">
          <span className="text-xs font-medium text-muted">Ek / ortak kart</span>
          <div className="mono-fig text-2xl font-semibold text-ink">
            {formatCurrency(summary.familyCoveredSpent, settings.currency)}
          </div>
          <div className="text-xs text-muted">Kişisel bütçeden düşmez</div>
        </div>

        <div className="p-4 sm:p-5 space-y-1">
          <span className="text-xs font-medium text-muted">Abonelikler</span>
          <div className="mono-fig text-2xl font-semibold text-ink">
            {formatCurrency(summary.subscriptionsSpent, settings.currency)}
          </div>
          <div className="flex items-center justify-between gap-2 text-xs text-muted">
            <span>Toplamın %{subscriptionSharePct}’i</span>
            <button
              type="button"
              onClick={() => onNavigate('subscriptions')}
              className="text-ink underline underline-offset-4 bg-transparent border-0 p-0 cursor-pointer"
            >
              Yönet
            </button>
          </div>
        </div>
      </section>

      {/* Compact Investment Recommendation Strip */}
      <InvestmentAdvisorCard onGoToIncomes={() => onNavigate('incomes')} />

      {/* Core Visuals: Where the Money Went + 6-Month Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Category Breakdown */}
        <section className="lg:col-span-5 sheet-panel p-5 flex flex-col gap-4">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h2 className="text-lg font-display font-semibold text-ink">Nereye harcadım?</h2>
              <p className="text-xs text-muted mt-0.5">Kategori bazlı dağılım</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('expenses')}
              className="text-xs font-medium text-ink underline underline-offset-4 bg-transparent border-0 p-0 cursor-pointer whitespace-nowrap"
            >
              Detaylar ({summary.scopedExpenses.length})
            </button>
          </div>

          {summary.categoryBreakdown.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-sm text-muted py-12">
              Bu ay için kayıtlı harcama yok.
            </div>
          ) : (
            <>
              <div
                className="h-4 w-full rounded-[3px] overflow-hidden flex gap-0.5 bg-paper-3"
                role="img"
                aria-label="Kategori dağılım çubuğu"
              >
                {summary.categoryBreakdown.map((cat, idx) => (
                  <div
                    key={cat.categoryId}
                    title={`${cat.name}: ${formatCurrency(cat.amount, settings.currency)} (%${cat.percentage.toFixed(1)})`}
                    style={{
                      width: `${Math.max(cat.percentage, 1.5)}%`,
                      backgroundColor: getSeriesToken(idx),
                    }}
                  />
                ))}
              </div>

              <div className="ruled-list flex-1">
                {summary.categoryBreakdown.map((cat, idx) => (
                  <div
                    key={cat.categoryId}
                    className="py-2 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        aria-hidden="true"
                        className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                        style={{ backgroundColor: getSeriesToken(idx) }}
                      />
                      <span className="font-medium text-ink truncate">{cat.name}</span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 mono-fig">
                      <span className="text-muted w-9 text-right">%{cat.percentage.toFixed(0)}</span>
                      <span className="font-medium text-ink min-w-[78px] text-right">
                        {formatCurrency(cat.amount, settings.currency)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>

        {/* Right: 6-Month Spending & Income Trend */}
        <section className="lg:col-span-7 sheet-panel p-5 flex flex-col gap-4">
          <div>
            <h2 className="text-lg font-display font-semibold text-ink">Aylık gidişat</h2>
            <p className="text-xs text-muted mt-0.5">
              Son altı ay harcama, abonelik ve hesaba gelen para karşılaştırması
            </p>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={trend} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                <CartesianGrid stroke="var(--color-rule)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: 'var(--color-muted)', fontSize: 12, fontFamily: 'var(--font-outlier)' }}
                  axisLine={{ stroke: 'var(--color-rule)' }}
                  tickLine={false}
                />
                <YAxis
                  width={68}
                  tick={{ fill: 'var(--color-muted)', fontSize: 11, fontFamily: 'var(--font-outlier)' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => formatCompactCurrency(v, settings.currency)}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--color-paper-2)',
                    borderColor: 'var(--color-ink)',
                    borderRadius: 'var(--radius-pill)',
                    fontSize: '12px',
                    color: 'var(--color-ink)',
                  }}
                  formatter={(value: number, name: string) => [
                    formatCurrency(value, settings.currency),
                    name,
                  ]}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  dataKey="normalSpend"
                  name="Normal Harcama"
                  stackId="spend"
                  fill="var(--color-accent)"
                  maxBarSize={24}
                />
                <Bar
                  dataKey="subscriptionSpend"
                  name="Abonelikler"
                  stackId="spend"
                  fill="var(--color-contour)"
                  radius={[2, 2, 0, 0]}
                  maxBarSize={24}
                />
                <Line
                  type="monotone"
                  dataKey="personalIncome"
                  name="Kişisel Gelir"
                  stroke="var(--color-green)"
                  strokeWidth={2}
                  dot={{ r: 3.5, fill: 'var(--color-green)', strokeWidth: 0 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Compact Card / Payment Method Breakdown Strip */}
      {summary.paymentMethodBreakdown.length > 0 && (
        <section className="sheet-panel p-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-sm font-display font-semibold text-ink">Kartlara göre dağılım</h2>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
              {summary.paymentMethodBreakdown.map((pm) => (
                <div key={pm.paymentMethodId} className="flex items-center gap-2">
                  <span className="text-muted">{pm.name}</span>
                  <span className="mono-fig font-semibold text-ink">
                    {formatCurrency(pm.amount, settings.currency)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
