import { buildExpenseEntries } from '../services/analytics/financeEngine';
import type { Expense, Income, Subscription } from '../types/finance';
import { buildDateInMonth, createId, getMonthKey, getTodayISO, shiftMonthKey } from '../utils/formatters';

export interface DemoDataSet {
  expenses: Expense[];
  subscriptions: Subscription[];
  incomes: Income[];
}

/**
 * Generates clean, universal 3-month sample data so anyone cloning the repository
 * can explore all dashboards, installments, subscriptions, and investment math immediately.
 */
export function generateSampleDemoData(): DemoDataSet {
  const currentMonth = getMonthKey(getTodayISO());
  const prevMonth = shiftMonthKey(currentMonth, -1);
  const twoMonthsAgo = shiftMonthKey(currentMonth, -2);

  const incomes: Income[] = [
    {
      id: createId('inc'),
      title: 'Aylık Maaş / Düzenli Gelir',
      amount: 28000,
      sourceType: 'work',
      isRecurring: true,
      dayOfMonth: 1,
      date: buildDateInMonth(twoMonthsAgo, 1),
      active: true,
      notes: 'Her ay düzenli hesaba yatan ana gelir',
    },
    {
      id: createId('inc'),
      title: 'Freelance Proje Ödemesi',
      amount: 4500,
      sourceType: 'work',
      isRecurring: false,
      date: buildDateInMonth(currentMonth, 12),
      active: true,
    },
    {
      id: createId('inc'),
      title: 'İkinci El Satış / Ek Giriş',
      amount: 1800,
      sourceType: 'other',
      isRecurring: false,
      date: buildDateInMonth(prevMonth, 18),
      active: true,
    },
  ];

  const subscriptions: Subscription[] = [
    {
      id: createId('sub'),
      name: 'Spotify Premium',
      amount: 59.99,
      billingCycle: 'monthly',
      billingDay: 5,
      categoryId: 'subscriptions',
      paymentMethodId: 'credit_card',
      active: true,
      startDate: buildDateInMonth(twoMonthsAgo, 5),
    },
    {
      id: createId('sub'),
      name: 'YouTube Premium',
      amount: 79.99,
      billingCycle: 'monthly',
      billingDay: 12,
      categoryId: 'subscriptions',
      paymentMethodId: 'credit_card',
      active: true,
      startDate: buildDateInMonth(twoMonthsAgo, 12),
    },
    {
      id: createId('sub'),
      name: 'Ev İnterneti & Mobil Hat',
      amount: 720,
      billingCycle: 'monthly',
      billingDay: 18,
      categoryId: 'bills',
      paymentMethodId: 'bank_card',
      active: true,
      startDate: buildDateInMonth(twoMonthsAgo, 18),
    },
    {
      id: createId('sub'),
      name: 'Spor Salonu Üyeliği',
      amount: 1250,
      billingCycle: 'monthly',
      billingDay: 1,
      categoryId: 'subscriptions',
      paymentMethodId: 'credit_card',
      active: true,
      startDate: buildDateInMonth(twoMonthsAgo, 1),
    },
    {
      id: createId('sub'),
      name: 'Kira / Sabit Barınma',
      amount: 9500,
      billingCycle: 'monthly',
      billingDay: 2,
      categoryId: 'housing',
      paymentMethodId: 'bank_card',
      active: true,
      startDate: buildDateInMonth(twoMonthsAgo, 2),
    },
  ];

  const rawExpenseInputs = [
    // Current month
    { date: buildDateInMonth(currentMonth, 3), amount: 1850, description: 'Migros Haftalık Market', categoryId: 'market', paymentMethodId: 'bank_card', source: 'statement' as const },
    { date: buildDateInMonth(currentMonth, 5), amount: 340, description: 'Starbucks & Öğle Kahvesi', categoryId: 'food', paymentMethodId: 'credit_card', source: 'ocr' as const },
    { date: buildDateInMonth(currentMonth, 6), amount: 650, description: 'Toplu Taşıma Aylık Kart', categoryId: 'transport', paymentMethodId: 'bank_card', source: 'statement' as const },
    { date: buildDateInMonth(currentMonth, 8), amount: 980, description: 'Yemeksepeti & Akşam Yemeği', categoryId: 'food', paymentMethodId: 'credit_card', source: 'ocr' as const },
    { date: buildDateInMonth(currentMonth, 9), amount: 1290, description: 'BİM & File Market', categoryId: 'market', paymentMethodId: 'bank_card', source: 'statement' as const },
    { date: buildDateInMonth(currentMonth, 10), amount: 4500, description: 'Spor Ayakkabı (3 Taksit)', categoryId: 'clothing', paymentMethodId: 'credit_card', source: 'manual' as const, installmentTotal: 3 },
    { date: buildDateInMonth(currentMonth, 11), amount: 1450, description: 'Ortak Ev Alışverişi (Ek Kart)', categoryId: 'market', paymentMethodId: 'sup_credit_card', source: 'ocr' as const },
    { date: buildDateInMonth(currentMonth, 14), amount: 520, description: 'Sinema & Etkinlik Bileti', categoryId: 'entertainment', paymentMethodId: 'cash', source: 'manual' as const },

    // Previous month
    { date: buildDateInMonth(prevMonth, 4), amount: 2420, description: 'Migros & Carrefour Market', categoryId: 'market', paymentMethodId: 'bank_card', source: 'statement' as const },
    { date: buildDateInMonth(prevMonth, 9), amount: 650, description: 'Toplu Taşıma Abonman', categoryId: 'transport', paymentMethodId: 'bank_card', source: 'statement' as const },
    { date: buildDateInMonth(prevMonth, 12), amount: 1640, description: 'Restoran & Kafe Harcamaları', categoryId: 'food', paymentMethodId: 'credit_card', source: 'ocr' as const },
    { date: buildDateInMonth(prevMonth, 16), amount: 780, description: 'Kitapyurdu & Online Kurs', categoryId: 'education', paymentMethodId: 'bank_card', source: 'statement' as const },
    { date: buildDateInMonth(prevMonth, 21), amount: 1850, description: 'Kışlık Giyim Alışverişi', categoryId: 'clothing', paymentMethodId: 'credit_card', source: 'ocr' as const },
    { date: buildDateInMonth(prevMonth, 24), amount: 1120, description: 'Ortak Kart Market', categoryId: 'market', paymentMethodId: 'sup_credit_card', source: 'ocr' as const },

    // Two months ago
    { date: buildDateInMonth(twoMonthsAgo, 5), amount: 2150, description: 'Aylık Market Alışverişi', categoryId: 'market', paymentMethodId: 'bank_card', source: 'statement' as const },
    { date: buildDateInMonth(twoMonthsAgo, 10), amount: 650, description: 'Toplu Taşıma', categoryId: 'transport', paymentMethodId: 'bank_card', source: 'statement' as const },
    { date: buildDateInMonth(twoMonthsAgo, 14), amount: 1490, description: 'Dışarıda Yemek & Kafe', categoryId: 'food', paymentMethodId: 'credit_card', source: 'ocr' as const },
    { date: buildDateInMonth(twoMonthsAgo, 19), amount: 3600, description: 'Bluetooth Kulaklık (2 Taksit)', categoryId: 'tech', paymentMethodId: 'credit_card', source: 'manual' as const, installmentTotal: 2 },
    { date: buildDateInMonth(twoMonthsAgo, 25), amount: 640, description: 'Eczane & Sağlık', categoryId: 'health', paymentMethodId: 'bank_card', source: 'statement' as const },
  ];

  const expenses: Expense[] = rawExpenseInputs.flatMap((inp) => buildExpenseEntries(inp));

  return { expenses, subscriptions, incomes };
}
