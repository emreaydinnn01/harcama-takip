import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { DEFAULT_CATEGORIES, DEFAULT_PAYMENT_METHODS, DEFAULT_SETTINGS } from '../config/defaults';
import { generateSampleDemoData } from '../data/demoSeed';
import {
  buildExpenseEntries,
  computeMonthlySummary,
  computeMultiMonthTrend,
  type CreateExpenseInput,
  type MonthlySummary,
  type MultiMonthTrendPoint,
} from '../services/analytics/financeEngine';
import { storageAdapter } from '../services/storage/indexedDbAdapter';
import type {
  AppSettings,
  BackupPayload,
  BudgetScope,
  Category,
  Expense,
  Income,
  PaymentMethod,
  Subscription,
} from '../types/finance';
import { getMonthKey, getTodayISO } from '../utils/formatters';

interface FinanceContextValue {
  loading: boolean;
  selectedMonth: string;
  setSelectedMonth: (monthKey: string) => void;
  budgetScope: BudgetScope;
  setBudgetScope: (scope: BudgetScope) => void;

  categories: Category[];
  paymentMethods: PaymentMethod[];
  expenses: Expense[];
  subscriptions: Subscription[];
  incomes: Income[];
  settings: AppSettings;

  summary: MonthlySummary;
  trend: MultiMonthTrendPoint[];

  // CRUD actions
  addExpense: (input: CreateExpenseInput) => Promise<Expense[]>;
  updateExpense: (expense: Expense) => Promise<void>;
  deleteExpense: (id: string) => Promise<void>;
  deleteInstallmentGroup: (groupId: string) => Promise<void>;
  importBulkTransactions: (expenses: Expense[], incomes: Income[]) => Promise<void>;

  saveSubscription: (sub: Subscription) => Promise<void>;
  deleteSubscription: (id: string) => Promise<void>;

  saveIncome: (income: Income) => Promise<void>;
  deleteIncome: (id: string) => Promise<void>;

  saveCategory: (cat: Category) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;

  savePaymentMethod: (method: PaymentMethod) => Promise<void>;
  deletePaymentMethod: (id: string) => Promise<void>;

  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;

  exportBackupJson: () => Promise<string>;
  importBackupJson: (jsonText: string) => Promise<void>;
  loadDemoData: () => Promise<void>;
  clearAllTransactions: () => Promise<void>;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

export const FinanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [loading, setLoading] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getMonthKey(getTodayISO()));
  const [budgetScope, setBudgetScope] = useState<BudgetScope>('all');

  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>(DEFAULT_PAYMENT_METHODS);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [incomes, setIncomes] = useState<Income[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

  const reloadAll = useCallback(async () => {
    const snap = await storageAdapter.loadAll();
    setCategories(snap.categories);
    setPaymentMethods(snap.paymentMethods);
    setExpenses(snap.expenses);
    setSubscriptions(snap.subscriptions);
    setIncomes(snap.incomes);
    setSettings(snap.settings);
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        await storageAdapter.initialize();
        if (mounted) {
          await reloadAll();
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [reloadAll]);

  // Sync light/dark mode attribute on document root & localStorage
  useEffect(() => {
    document.documentElement.dataset.mode = settings.theme;
    try {
      localStorage.setItem('harcama_takip_mode', settings.theme);
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }, [settings.theme]);

  const summary = useMemo(
    () =>
      computeMonthlySummary(
        selectedMonth,
        expenses,
        subscriptions,
        incomes,
        paymentMethods,
        categories,
        settings,
        budgetScope
      ),
    [selectedMonth, expenses, subscriptions, incomes, paymentMethods, categories, settings, budgetScope]
  );

  const trend = useMemo(
    () =>
      computeMultiMonthTrend(
        selectedMonth,
        6,
        expenses,
        subscriptions,
        incomes,
        paymentMethods,
        budgetScope
      ),
    [selectedMonth, expenses, subscriptions, incomes, paymentMethods, budgetScope]
  );

  const addExpense = useCallback(
    async (input: CreateExpenseInput) => {
      const entries = buildExpenseEntries(input);
      await storageAdapter.saveExpensesBulk(entries);
      await reloadAll();
      return entries;
    },
    [reloadAll]
  );

  const updateExpense = useCallback(
    async (expense: Expense) => {
      await storageAdapter.saveExpense(expense);
      await reloadAll();
    },
    [reloadAll]
  );

  const deleteExpense = useCallback(
    async (id: string) => {
      await storageAdapter.deleteExpense(id);
      await reloadAll();
    },
    [reloadAll]
  );

  const deleteInstallmentGroup = useCallback(
    async (groupId: string) => {
      await storageAdapter.deleteInstallmentGroup(groupId);
      await reloadAll();
    },
    [reloadAll]
  );

  const importBulkTransactions = useCallback(
    async (newExpenses: Expense[], newIncomes: Income[]) => {
      if (newExpenses.length) await storageAdapter.saveExpensesBulk(newExpenses);
      if (newIncomes.length) await storageAdapter.saveIncomesBulk(newIncomes);
      await reloadAll();
    },
    [reloadAll]
  );

  const saveSubscription = useCallback(
    async (sub: Subscription) => {
      await storageAdapter.saveSubscription(sub);
      await reloadAll();
    },
    [reloadAll]
  );

  const deleteSubscription = useCallback(
    async (id: string) => {
      await storageAdapter.deleteSubscription(id);
      await reloadAll();
    },
    [reloadAll]
  );

  const saveIncome = useCallback(
    async (income: Income) => {
      await storageAdapter.saveIncome(income);
      await reloadAll();
    },
    [reloadAll]
  );

  const deleteIncome = useCallback(
    async (id: string) => {
      await storageAdapter.deleteIncome(id);
      await reloadAll();
    },
    [reloadAll]
  );

  const saveCategory = useCallback(
    async (cat: Category) => {
      await storageAdapter.saveCategory(cat);
      await reloadAll();
    },
    [reloadAll]
  );

  const deleteCategory = useCallback(
    async (id: string) => {
      await storageAdapter.deleteCategory(id);
      await reloadAll();
    },
    [reloadAll]
  );

  const savePaymentMethod = useCallback(
    async (method: PaymentMethod) => {
      await storageAdapter.savePaymentMethod(method);
      await reloadAll();
    },
    [reloadAll]
  );

  const deletePaymentMethod = useCallback(
    async (id: string) => {
      await storageAdapter.deletePaymentMethod(id);
      await reloadAll();
    },
    [reloadAll]
  );

  const updateSettings = useCallback(
    async (partial: Partial<AppSettings>) => {
      const merged: AppSettings = { ...settings, ...partial, id: 'default' };
      await storageAdapter.saveSettings(merged);
      setSettings(merged);
    },
    [settings]
  );

  const exportBackupJson = useCallback(async () => {
    const payload = await storageAdapter.exportBackup();
    return JSON.stringify(payload, null, 2);
  }, []);

  const importBackupJson = useCallback(
    async (jsonText: string) => {
      const parsed = JSON.parse(jsonText) as BackupPayload;
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.expenses)) {
        throw new Error('Geçersiz yedek dosyası formatı.');
      }
      await storageAdapter.importBackup(parsed);
      await reloadAll();
    },
    [reloadAll]
  );

  const loadDemoData = useCallback(async () => {
    const demo = generateSampleDemoData();
    await storageAdapter.clearTransactions();
    await storageAdapter.saveExpensesBulk(demo.expenses);
    for (const s of demo.subscriptions) {
      await storageAdapter.saveSubscription(s);
    }
    await storageAdapter.saveIncomesBulk(demo.incomes);
    await reloadAll();
  }, [reloadAll]);

  const clearAllTransactions = useCallback(async () => {
    await storageAdapter.clearTransactions();
    await reloadAll();
  }, [reloadAll]);

  const value: FinanceContextValue = {
    loading,
    selectedMonth,
    setSelectedMonth,
    budgetScope,
    setBudgetScope,
    categories,
    paymentMethods,
    expenses,
    subscriptions,
    incomes,
    settings,
    summary,
    trend,
    addExpense,
    updateExpense,
    deleteExpense,
    deleteInstallmentGroup,
    importBulkTransactions,
    saveSubscription,
    deleteSubscription,
    saveIncome,
    deleteIncome,
    saveCategory,
    deleteCategory,
    savePaymentMethod,
    deletePaymentMethod,
    updateSettings,
    exportBackupJson,
    importBackupJson,
    loadDemoData,
    clearAllTransactions,
  };

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
};

export function useFinance(): FinanceContextValue {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error('useFinance must be used inside FinanceProvider');
  return ctx;
}
