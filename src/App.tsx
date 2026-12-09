import React, { useState } from 'react';
import { DashboardView } from './components/dashboard/DashboardView';
import { ExpensesView } from './components/expenses/ExpensesView';
import { ImportView } from './components/importer/ImportView';
import { IncomesView } from './components/incomes/IncomesView';
import { AppLayout } from './components/layout/AppLayout';
import { SettingsView } from './components/settings/SettingsView';
import { SubscriptionsView } from './components/subscriptions/SubscriptionsView';
import { FinanceProvider, useFinance } from './context/FinanceContext';
import type { NavigationTab } from './types/finance';

const AppShell: React.FC = () => {
  const { loading } = useFinance();
  const [activeTab, setActiveTab] = useState<NavigationTab>('dashboard');

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-paper text-ink">
        <div className="flex items-center gap-3 text-sm font-medium" role="status">
          <span
            aria-hidden="true"
            className="w-4 h-4 rounded-full border-2 border-ink border-t-transparent motion-safe:animate-spin"
          />
          <span>Harcama Takip yükleniyor…</span>
        </div>
      </div>
    );
  }

  return (
    <AppLayout activeTab={activeTab} onSelectTab={setActiveTab}>
      {activeTab === 'dashboard' && <DashboardView onNavigate={setActiveTab} />}
      {activeTab === 'expenses' && <ExpensesView onNavigate={setActiveTab} />}
      {activeTab === 'incomes' && <IncomesView />}
      {activeTab === 'subscriptions' && <SubscriptionsView />}
      {activeTab === 'import' && <ImportView onNavigate={setActiveTab} />}
      {activeTab === 'settings' && <SettingsView />}
    </AppLayout>
  );
};

export const App: React.FC = () => {
  return (
    <FinanceProvider>
      <AppShell />
    </FinanceProvider>
  );
};

export default App;
