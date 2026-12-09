export type ExpenseSource = 'manual' | 'statement' | 'ocr' | 'subscription' | 'paste';

export type PaymentMethodType =
  | 'debit'
  | 'credit_sup'
  | 'credit_own'
  | 'cash'
  | 'family_direct'
  | 'other';

export type IncomeSourceType = 'scholarship' | 'family' | 'relative' | 'work' | 'other';

export type InvestmentStrategy = 'conservative' | 'balanced' | 'aggressive';

export type BudgetScope = 'all' | 'personal' | 'family';

export type NavigationTab =
  | 'dashboard'
  | 'expenses'
  | 'incomes'
  | 'subscriptions'
  | 'import'
  | 'settings';

export interface Category {
  id: string;
  name: string;
  color: string;
  icon: string;
  keywords: string[];
  isSystem?: boolean;
}

export interface PaymentMethod {
  id: string;
  name: string;
  type: PaymentMethodType;
  color: string;
  deductsFromPersonalBudget: boolean;
  description?: string;
  isSystem?: boolean;
}

export interface Expense {
  id: string;
  date: string; // YYYY-MM-DD
  amount: number;
  description: string;
  categoryId: string;
  paymentMethodId: string;
  source: ExpenseSource;
  subscriptionId?: string;
  installmentGroupId?: string;
  installmentIndex?: number;
  installmentTotal?: number;
  totalPurchaseAmount?: number;
  fingerprint?: string;
  notes?: string;
  createdAt: string;
}

export interface Subscription {
  id: string;
  name: string;
  amount: number;
  billingCycle: 'monthly' | 'yearly';
  billingDay: number; // 1..31
  categoryId: string;
  paymentMethodId: string;
  active: boolean;
  startDate: string; // YYYY-MM-DD
  notes?: string;
}

export interface Income {
  id: string;
  title: string;
  amount: number;
  sourceType: IncomeSourceType;
  isRecurring: boolean;
  dayOfMonth?: number; // 1..31 for recurring incomes (e.g. scholarships)
  date: string; // YYYY-MM-DD (effective start date if recurring, exact date if one-time)
  active: boolean;
  fingerprint?: string;
  notes?: string;
}

export interface AppSettings {
  id: 'default';
  currency: string;
  monthlyBudgetTarget: number;
  investmentStrategy: InvestmentStrategy;
  geminiApiKey: string;
  theme: 'dark' | 'light';
}

export interface ImportDraftRow {
  tempId: string;
  date: string; // YYYY-MM-DD
  description: string;
  amount: number;
  kind: 'expense' | 'income' | 'ignore';
  categoryId: string;
  paymentMethodId: string;
  incomeSourceType: IncomeSourceType;
  installmentTotal: number;
  isDuplicate: boolean;
  duplicateReason?: string;
  selected: boolean;
  rawText?: string;
  confidence?: number;
}

export interface BackupPayload {
  schemaVersion: number;
  exportedAt: string;
  categories: Category[];
  paymentMethods: PaymentMethod[];
  expenses: Expense[];
  subscriptions: Subscription[];
  incomes: Income[];
  settings: AppSettings;
}

/**
 * Computed effective transaction for a given month — combines persisted expenses
 * with projected active subscriptions so subscriptions automatically appear
 * in charts and expense lists without duplicating records.
 */
export interface EffectiveExpense extends Expense {
  isProjectedSubscription?: boolean;
  isDeductedFromPersonal: boolean;
}

export interface EffectiveIncome extends Income {
  isProjectedRecurring?: boolean;
}
