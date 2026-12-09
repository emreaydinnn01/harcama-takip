import type {
  AppSettings,
  BackupPayload,
  Category,
  Expense,
  Income,
  PaymentMethod,
  Subscription,
} from '../../types/finance';

export interface FinanceSnapshot {
  categories: Category[];
  paymentMethods: PaymentMethod[];
  expenses: Expense[];
  subscriptions: Subscription[];
  incomes: Income[];
  settings: AppSettings;
}

/**
 * Storage abstraction layer.
 * Swapping IndexedDB for SQLite, REST API, or Firebase only requires
 * implementing this interface without changing UI or analytics code.
 */
export interface FinanceStorageAdapter {
  initialize(): Promise<void>;
  loadAll(): Promise<FinanceSnapshot>;

  // Expenses
  saveExpense(expense: Expense): Promise<void>;
  saveExpensesBulk(expenses: Expense[]): Promise<void>;
  deleteExpense(id: string): Promise<void>;
  deleteInstallmentGroup(groupId: string): Promise<void>;

  // Subscriptions
  saveSubscription(subscription: Subscription): Promise<void>;
  deleteSubscription(id: string): Promise<void>;

  // Incomes
  saveIncome(income: Income): Promise<void>;
  saveIncomesBulk(incomes: Income[]): Promise<void>;
  deleteIncome(id: string): Promise<void>;

  // Dynamic metadata
  saveCategory(category: Category): Promise<void>;
  deleteCategory(id: string): Promise<void>;
  savePaymentMethod(method: PaymentMethod): Promise<void>;
  deletePaymentMethod(id: string): Promise<void>;

  // Settings
  saveSettings(settings: AppSettings): Promise<void>;

  // Backup & Reset
  exportBackup(): Promise<BackupPayload>;
  importBackup(payload: BackupPayload): Promise<void>;
  clearTransactions(): Promise<void>;
}
