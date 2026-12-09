import React from 'react';
import { INVESTMENT_STRATEGIES } from '../../config/defaults';
import { useFinance } from '../../context/FinanceContext';
import type { InvestmentStrategy } from '../../types/finance';
import { formatCurrency } from '../../utils/formatters';

interface InvestmentAdvisorCardProps {
  onGoToIncomes: () => void;
}

export const InvestmentAdvisorCard: React.FC<InvestmentAdvisorCardProps> = ({ onGoToIncomes }) => {
  const { summary, settings, updateSettings } = useFinance();
  const inv = summary.investment;

  return (
    <section
      aria-label="Aylık yatırım ve birikim özeti"
      className="sheet-panel p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
    >
      <div className="space-y-2 min-w-0">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span
            className={
              inv.status === 'positive'
                ? 'chip chip--green'
                : inv.status === 'deficit'
                  ? 'chip chip--error'
                  : 'chip chip--neutral'
            }
          >
            Yatırım önerisi
          </span>
          <span className="text-xs text-muted">Sadece hesaba gelen para ve kendi harcamana göre</span>
        </div>

        <h2 className="text-xl font-display font-semibold text-ink">{inv.headline}</h2>

        {inv.status !== 'no_income' ? (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted mono-fig">
            <span>
              Gelen para <strong className="text-green">+{formatCurrency(inv.totalPersonalIncome, settings.currency)}</strong>
            </span>
            <span>
              Kendi harcaman <strong className="text-ink">-{formatCurrency(inv.personalSpentSoFar, settings.currency)}</strong>
            </span>
            <span>
              Kalan <strong className="text-ink">{formatCurrency(inv.currentNetBalance, settings.currency)}</strong>
            </span>
            {inv.safetyBuffer > 0 && (
              <span>
                Tampon <strong className="text-ink-2">{formatCurrency(inv.safetyBuffer, settings.currency)}</strong>
              </span>
            )}
          </div>
        ) : (
          <p className="text-xs text-muted">{inv.explanation}</p>
        )}
      </div>

      <div className="shrink-0 flex items-center gap-2">
        {inv.status === 'no_income' ? (
          <button type="button" onClick={onGoToIncomes} className="btn btn--primary">
            Gelen para ekle
          </button>
        ) : (
          <div className="segmented" role="group" aria-label="Yatırım stratejisi">
            {(Object.keys(INVESTMENT_STRATEGIES) as InvestmentStrategy[]).map((key) => {
              const st = INVESTMENT_STRATEGIES[key];
              return (
                <button
                  key={key}
                  type="button"
                  data-active={settings.investmentStrategy === key}
                  onClick={() => updateSettings({ investmentStrategy: key })}
                  className="segmented__btn"
                  title={st.description}
                >
                  {key === 'conservative'
                    ? 'Temkinli %50'
                    : key === 'balanced'
                      ? 'Dengeli %70'
                      : 'Agresif %85'}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
