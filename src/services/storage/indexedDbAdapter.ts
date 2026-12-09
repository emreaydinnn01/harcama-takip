import Dexie, { type Table } from 'dexie';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_PAYMENT_METHODS,
  DEFAULT_SETTINGS,
} from '../../config/defaults';
import type {
  AppSettings,
  BackupPayload,
  Category,
  Expense,
  Income,
  PaymentMethod,
  Subscription,
} from '../../types/finance';
import type { FinanceSnapshot, FinanceStorageAdapter } from './types';

class HarcamaTakipDB extends Dexie {
  categories!: Table<Category, string>;
  paymentMethods!: Table<PaymentMethod, string>;
  expenses!: Table<Expense, string>;
  subscriptions!: Table<Subscription, string>;
  incomes!: Table<Income, string>;
  settings!: Table<AppSettings, string>;

  constructor() {
    super('HarcamaTakipOSS_v1');
    this.version(1).stores({
      categories: 'id, name',
      paymentMethods: 'id, name, type',
      expenses: 'id, date, categoryId, paymentMethodId, installmentGroupId, fingerprint',
      subscriptions: 'id, name, active, paymentMethodId',
      incomes: 'id, date, sourceType, isRecurring, fingerprint',
      settings: 'id',
    });
  }
}

export class IndexedDbStorageAdapter implements FinanceStorageAdapter {
  private db: HarcamaTakipDB;

  constructor() {
    this.db = new HarcamaTakipDB();
  }

  async initialize(): Promise<void> {
    await this.db.open();

    const [catCount, pmCount, settings] = await Promise.all([
      this.db.categories.count(),
      this.db.paymentMethods.count(),
      this.db.settings.get('default'),
    ]);

    if (catCount === 0) {
      await this.db.categories.bulkPut(DEFAULT_CATEGORIES);
    } else {
      // Non-destructively merge newly added built-in merchant keywords into existing system categories
      const existingCats = await this.db.categories.toArray();
      const existingMap = new Map(existingCats.map((c) => [c.id, c]));
      const updates: Category[] = [];
      for (const defCat of DEFAULT_CATEGORIES) {
        const cur = existingMap.get(defCat.id);
        if (!cur) {
          updates.push(defCat);
        } else {
          const mergedKw = Array.from(new Set([...(cur.keywords ?? []), ...defCat.keywords]));
          if (mergedKw.length !== (cur.keywords ?? []).length) {
            updates.push({ ...cur, keywords: mergedKw });
          }
        }
      }
      if (updates.length > 0) {
        await this.db.categories.bulkPut(updates);
      }
    }

    if (pmCount === 0) {
      await this.db.paymentMethods.bulkPut(DEFAULT_PAYMENT_METHODS);
    }

    if (!settings) {
      await this.db.settings.put(DEFAULT_SETTINGS);
    }
  }

  async loadAll(): Promise<FinanceSnapshot> {
    const [categories, paymentMethods, expenses, subscriptions, incomes, settings] =
      await Promise.all([
        this.db.categories.toArray(),
        this.db.paymentMethods.toArray(),
        this.db.expenses.orderBy('date').reverse().toArray(),
        this.db.subscriptions.toArray(),
        this.db.incomes.orderBy('date').reverse().toArray(),
        this.db.settings.get('default'),
      ]);

    return {
      categories: categories.length ? categories : DEFAULT_CATEGORIES,
      paymentMethods: paymentMethods.length ? paymentMethods : DEFAULT_PAYMENT_METHODS,
      expenses,
      subscriptions,
      incomes,
      settings: settings ?? DEFAULT_SETTINGS,
    };
  }

  async saveExpense(expense: Expense): Promise<void> {
    await this.db.expenses.put(expense);
  }

  async saveExpensesBulk(expenses: Expense[]): Promise<void> {
    if (expenses.length === 0) return;
    await this.db.expenses.bulkPut(expenses);
  }

  async deleteExpense(id: string): Promise<void> {
    await this.db.expenses.delete(id);
  }

  async deleteInstallmentGroup(groupId: string): Promise<void> {
    await this.db.expenses.where('installmentGroupId').equals(groupId).delete();
  }

  async saveSubscription(subscription: Subscription): Promise<void> {
    await this.db.subscriptions.put(subscription);
  }

  async deleteSubscription(id: string): Promise<void> {
    await this.db.subscriptions.delete(id);
  }

  async saveIncome(income: Income): Promise<void> {
    await this.db.incomes.put(income);
  }

  async saveIncomesBulk(incomes: Income[]): Promise<void> {
    if (incomes.length === 0) return;
    await this.db.incomes.bulkPut(incomes);
  }

  async deleteIncome(id: string): Promise<void> {
    await this.db.incomes.delete(id);
  }

  async saveCategory(category: Category): Promise<void> {
    await this.db.categories.put(category);
  }

  async deleteCategory(id: string): Promise<void> {
    await this.db.categories.delete(id);
  }

  async savePaymentMethod(method: PaymentMethod): Promise<void> {
    await this.db.paymentMethods.put(method);
  }

  async deletePaymentMethod(id: string): Promise<void> {
    await this.db.paymentMethods.delete(id);
  }

  async saveSettings(settings: AppSettings): Promise<void> {
    await this.db.settings.put({ ...settings, id: 'default' });
  }

  async exportBackup(): Promise<BackupPayload> {
    const snapshot = await this.loadAll();
    return {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      ...snapshot,
    };
  }

  async importBackup(payload: BackupPayload): Promise<void> {
    await this.db.transaction(
      'rw',
      [
        this.db.categories,
        this.db.paymentMethods,
        this.db.expenses,
        this.db.subscriptions,
        this.db.incomes,
        this.db.settings,
      ],
      async () => {
        await Promise.all([
          this.db.categories.clear(),
          this.db.paymentMethods.clear(),
          this.db.expenses.clear(),
          this.db.subscriptions.clear(),
          this.db.incomes.clear(),
        ]);

        await this.db.categories.bulkPut(
          payload.categories?.length ? payload.categories : DEFAULT_CATEGORIES
        );
        await this.db.paymentMethods.bulkPut(
          payload.paymentMethods?.length ? payload.paymentMethods : DEFAULT_PAYMENT_METHODS
        );
        if (payload.expenses?.length) await this.db.expenses.bulkPut(payload.expenses);
        if (payload.subscriptions?.length)
          await this.db.subscriptions.bulkPut(payload.subscriptions);
        if (payload.incomes?.length) await this.db.incomes.bulkPut(payload.incomes);
        await this.db.settings.put(
          payload.settings ? { ...DEFAULT_SETTINGS, ...payload.settings, id: 'default' } : DEFAULT_SETTINGS
        );
      }
    );
  }

  async clearTransactions(): Promise<void> {
    await this.db.transaction('rw', [this.db.expenses, this.db.subscriptions, this.db.incomes], async () => {
      await Promise.all([
        this.db.expenses.clear(),
        this.db.subscriptions.clear(),
        this.db.incomes.clear(),
      ]);
    });
  }
}

export const storageAdapter: FinanceStorageAdapter = new IndexedDbStorageAdapter();
