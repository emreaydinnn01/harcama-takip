import React, { useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Menu,
  Moon,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import type { NavigationTab } from '../../types/finance';
import { formatMonthLabel, getMonthKey, getTodayISO, shiftMonthKey } from '../../utils/formatters';

interface AppLayoutProps {
  activeTab: NavigationTab;
  onSelectTab: (tab: NavigationTab) => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: NavigationTab; label: string }[] = [
  { id: 'dashboard', label: 'Genel bakış' },
  { id: 'expenses', label: 'Harcamalar' },
  { id: 'incomes', label: 'Gelen para' },
  { id: 'subscriptions', label: 'Abonelikler' },
  { id: 'import', label: 'Ekstre ve OCR' },
  { id: 'settings', label: 'Ayarlar' },
];

export const AppLayout: React.FC<AppLayoutProps> = ({ activeTab, onSelectTab, children }) => {
  const {
    selectedMonth,
    setSelectedMonth,
    settings,
    updateSettings,
    expenses,
    incomes,
    subscriptions,
    loadDemoData,
  } = useFinance();

  const [mobileOpen, setMobileOpen] = useState(false);

  const currentMonthKey = getMonthKey(getTodayISO());
  const isEmpty = expenses.length === 0 && incomes.length === 0 && subscriptions.length === 0;

  return (
    <div className="min-h-screen flex flex-col bg-paper text-ink">
      {/* Single Clean Sticky Top Navigation Bar */}
      <header className="sticky top-0 z-[var(--z-sticky-nav)] bg-paper-2 border-b border-rule">
        <div className="container h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 min-w-0">
            <button
              type="button"
              onClick={() => onSelectTab('dashboard')}
              aria-label="Harcama Takip ana ekran"
              className="inline-flex items-center gap-2.5 text-ink font-display text-lg font-semibold tracking-tight whitespace-nowrap cursor-pointer bg-transparent border-0 p-0"
            >
              <span
                aria-hidden="true"
                className="w-7 h-7 rounded-[var(--radius-pill)] bg-ink text-paper-2 inline-flex items-center justify-center shrink-0"
              >
                <BookOpen className="w-4 h-4" />
              </span>
              <span>Harcama Takip</span>
            </button>

            <nav aria-label="Ana gezinme" className="hidden lg:flex items-center gap-1">
              {NAV_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  data-active={activeTab === item.id}
                  onClick={() => onSelectTab(item.id)}
                  className="nav-link"
                >
                  {item.label}
                </button>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-0.5 rounded-[var(--radius-pill)] bg-paper-3 border border-rule p-0.5">
              <button
                type="button"
                onClick={() => setSelectedMonth(shiftMonthKey(selectedMonth, -1))}
                className="btn btn--ghost btn--sm btn--icon"
                aria-label="Önceki ay"
                title="Önceki ay"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2 text-xs font-medium text-ink mono-fig min-w-[104px] text-center whitespace-nowrap">
                {formatMonthLabel(selectedMonth)}
              </span>
              <button
                type="button"
                onClick={() => setSelectedMonth(shiftMonthKey(selectedMonth, 1))}
                className="btn btn--ghost btn--sm btn--icon"
                aria-label="Sonraki ay"
                title="Sonraki ay"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              {selectedMonth !== currentMonthKey && (
                <button
                  type="button"
                  onClick={() => setSelectedMonth(currentMonthKey)}
                  className="segmented__btn"
                  data-active="true"
                >
                  Bugün
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
              className="btn btn--icon"
              aria-label={settings.theme === 'dark' ? 'Açık tema' : 'Koyu tema'}
              title={settings.theme === 'dark' ? 'Açık tema' : 'Koyu tema'}
            >
              {settings.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {mobileOpen ? (
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="lg:hidden btn btn--icon"
                aria-label="Menüyü kapat"
                aria-expanded="true"
              >
                <X className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden btn btn--icon"
                aria-label="Menüyü aç"
                aria-expanded="false"
              >
                <Menu className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileOpen && (
          <nav
            aria-label="Mobil gezinme"
            className="lg:hidden border-t border-rule bg-paper-2 px-4 py-3 flex flex-wrap gap-1.5"
          >
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                data-active={activeTab === item.id}
                onClick={() => {
                  onSelectTab(item.id);
                  setMobileOpen(false);
                }}
                className="nav-link"
              >
                {item.label}
              </button>
            ))}
          </nav>
        )}
      </header>

      {/* Main Workspace */}
      <main className="flex-1 container py-6 sm:py-8">
        {isEmpty && (
          <div className="mb-6 sheet-panel p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm text-ink-2">
              Henüz kayıtlı veri yok. İstersen 3 aylık örnek veriyle ekranları hemen inceleyebilirsin.
            </div>
            <button
              type="button"
              onClick={() => loadDemoData()}
              className="btn btn--primary btn--sm whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Örnek veri yükle</span>
            </button>
          </div>
        )}
        {children}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-rule bg-paper">
        <div className="container py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <span>Veriler sadece bu tarayıcıda yerel saklanır.</span>
          <button
            type="button"
            onClick={() => onSelectTab('settings')}
            className="text-ink-2 underline underline-offset-4 bg-transparent border-0 p-0 cursor-pointer hover:text-ink whitespace-nowrap"
          >
            Yedek ve ayarlar
          </button>
        </div>
      </footer>
    </div>
  );
};
