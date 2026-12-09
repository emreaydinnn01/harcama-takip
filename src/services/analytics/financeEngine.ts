import { FALLBACK_CATEGORY_ID, INVESTMENT_STRATEGIES } from '../../config/defaults';
import type {
  AppSettings,
  BudgetScope,
  Category,
  EffectiveExpense,
  EffectiveIncome,
  Expense,
  Income,
  PaymentMethod,
  Subscription,
} from '../../types/finance';
import {
  buildDateInMonth,
  buildTransactionFingerprint,
  createId,
  formatMonthLabel,
  getDaysInMonth,
  getMonthKey,
  getTodayISO,
  shiftMonthKey,
} from '../../utils/formatters';

export interface CreateExpenseInput {
  date: string;
  amount: number;
  description: string;
  categoryId: string;
  paymentMethodId: string;
  source: Expense['source'];
  installmentTotal?: number;
  notes?: string;
}

/**
 * Expands a single purchase into 1 or N monthly installment Expense entries.
 * Rounding remainders are absorbed into the first installment so sum === totalPurchaseAmount.
 */
export function buildExpenseEntries(input: CreateExpenseInput): Expense[] {
  const totalCount = Math.max(1, Math.min(36, Math.round(input.installmentTotal ?? 1)));
  const totalAmount = Math.max(0, Number(input.amount));
  const nowIso = new Date().toISOString();

  if (totalCount === 1) {
    return [
      {
        id: createId('exp'),
        date: input.date,
        amount: Math.round(totalAmount * 100) / 100,
        description: input.description.trim(),
        categoryId: input.categoryId || FALLBACK_CATEGORY_ID,
        paymentMethodId: input.paymentMethodId,
        source: input.source,
        fingerprint: buildTransactionFingerprint(input.date, totalAmount, input.description),
        notes: input.notes?.trim() || undefined,
        createdAt: nowIso,
      },
    ];
  }

  const groupId = createId('inst');
  const startMonthKey = getMonthKey(input.date);
  const purchaseDay = Number(input.date.split('-')[2]) || 1;
  const baseInstallment = Math.floor((totalAmount / totalCount) * 100) / 100;
  const remainder = Math.round((totalAmount - baseInstallment * totalCount) * 100) / 100;

  const entries: Expense[] = [];
  for (let i = 0; i < totalCount; i++) {
    const targetMonth = shiftMonthKey(startMonthKey, i);
    const targetDate = buildDateInMonth(targetMonth, purchaseDay);
    const partAmount = i === 0 ? Math.round((baseInstallment + remainder) * 100) / 100 : baseInstallment;

    entries.push({
      id: createId('exp'),
      date: targetDate,
      amount: partAmount,
      description: input.description.trim(),
      categoryId: input.categoryId || FALLBACK_CATEGORY_ID,
      paymentMethodId: input.paymentMethodId,
      source: input.source,
      installmentGroupId: groupId,
      installmentIndex: i + 1,
      installmentTotal: totalCount,
      totalPurchaseAmount: Math.round(totalAmount * 100) / 100,
      fingerprint: buildTransactionFingerprint(
        targetDate,
        partAmount,
        `${input.description}_${i + 1}_${totalCount}`
      ),
      notes: input.notes?.trim() || undefined,
      createdAt: nowIso,
    });
  }

  return entries;
}

export function getEffectiveExpensesForMonth(
  monthKey: string,
  expenses: Expense[],
  subscriptions: Subscription[],
  paymentMethods: PaymentMethod[]
): EffectiveExpense[] {
  const pmMap = new Map(paymentMethods.map((pm) => [pm.id, pm]));

  const persistedInMonth: EffectiveExpense[] = expenses
    .filter((e) => getMonthKey(e.date) === monthKey)
    .map((e) => ({
      ...e,
      isProjectedSubscription: false,
      isDeductedFromPersonal: pmMap.get(e.paymentMethodId)?.deductsFromPersonalBudget ?? true,
    }));

  const loggedSubscriptionIds = new Set(
    persistedInMonth.map((e) => e.subscriptionId).filter(Boolean) as string[]
  );

  const projectedSubscriptions: EffectiveExpense[] = [];
  const [, targetMonthNumStr] = monthKey.split('-');
  const targetMonthNum = Number(targetMonthNumStr);

  for (const sub of subscriptions) {
    if (!sub.active) continue;
    if (loggedSubscriptionIds.has(sub.id)) continue;

    const startMonth = getMonthKey(sub.startDate);
    if (monthKey < startMonth) continue;

    if (sub.billingCycle === 'yearly') {
      const startMonthNum = Number(sub.startDate.split('-')[1]);
      if (startMonthNum !== targetMonthNum) continue;
    }

    const billedDate = buildDateInMonth(monthKey, sub.billingDay);
    projectedSubscriptions.push({
      id: `sub_proj_${sub.id}_${monthKey}`,
      date: billedDate,
      amount: sub.amount,
      description: sub.name,
      categoryId: sub.categoryId || 'subscriptions',
      paymentMethodId: sub.paymentMethodId,
      source: 'subscription',
      subscriptionId: sub.id,
      notes: sub.notes,
      createdAt: sub.startDate,
      isProjectedSubscription: true,
      isDeductedFromPersonal: pmMap.get(sub.paymentMethodId)?.deductsFromPersonalBudget ?? true,
    });
  }

  return [...persistedInMonth, ...projectedSubscriptions].sort((a, b) =>
    b.date.localeCompare(a.date)
  );
}

export function getEffectiveIncomesForMonth(
  monthKey: string,
  incomes: Income[]
): EffectiveIncome[] {
  const result: EffectiveIncome[] = [];

  for (const inc of incomes) {
    if (inc.isRecurring) {
      if (!inc.active) continue;
      const startMonth = getMonthKey(inc.date);
      if (monthKey < startMonth) continue;
      const effectiveDate = buildDateInMonth(monthKey, inc.dayOfMonth ?? (Number(inc.date.split('-')[2]) || 1));
      result.push({
        ...inc,
        id: `inc_proj_${inc.id}_${monthKey}`,
        date: effectiveDate,
        isProjectedRecurring: true,
      });
    } else {
      if (getMonthKey(inc.date) === monthKey) {
        result.push({
          ...inc,
          isProjectedRecurring: false,
        });
      }
    }
  }

  return result.sort((a, b) => b.date.localeCompare(a.date));
}

export function filterExpensesByScope(
  items: EffectiveExpense[],
  scope: BudgetScope
): EffectiveExpense[] {
  if (scope === 'personal') {
    return items.filter((e) => e.isDeductedFromPersonal);
  }
  if (scope === 'family') {
    return items.filter((e) => !e.isDeductedFromPersonal);
  }
  return items;
}

export interface CategoryBreakdownItem {
  categoryId: string;
  name: string;
  color: string;
  amount: number;
  percentage: number;
  count: number;
}

export interface PaymentMethodBreakdownItem {
  paymentMethodId: string;
  name: string;
  color: string;
  amount: number;
  percentage: number;
  count: number;
  deductsFromPersonalBudget: boolean;
}

export interface DailySpendPoint {
  day: number;
  label: string;
  personal: number;
  family: number;
  total: number;
}

export interface InvestmentRecommendation {
  status: 'no_income' | 'positive' | 'tight' | 'deficit';
  strategyLabel: string;
  investRatio: number;
  bufferRatio: number;
  totalPersonalIncome: number;
  personalSpentSoFar: number;
  upcomingPersonalSubscriptions: number;
  projectedRemainingVariableSpend: number;
  currentNetBalance: number;
  estimatedMonthEndSurplus: number;
  recommendedInvestment: number;
  safetyBuffer: number;
  headline: string;
  explanation: string;
}

export interface MonthlySummary {
  monthKey: string;
  totalSpent: number;
  personalSpent: number;
  familyCoveredSpent: number;
  subscriptionsSpent: number;
  personalSubscriptionsSpent: number;
  prevMonthTotalSpent: number;
  monthOverMonthChangePct: number | null;
  dailyAverage: number;
  totalPersonalIncome: number;
  recurringIncomeTotal: number;
  extraIncomeTotal: number;
  budgetUsagePct: number | null;
  topCategory: CategoryBreakdownItem | null;
  categoryBreakdown: CategoryBreakdownItem[];
  paymentMethodBreakdown: PaymentMethodBreakdownItem[];
  dailySpending: DailySpendPoint[];
  investment: InvestmentRecommendation;
  effectiveExpenses: EffectiveExpense[];
  scopedExpenses: EffectiveExpense[];
  effectiveIncomes: EffectiveIncome[];
}

export function computeMonthlySummary(
  monthKey: string,
  allExpenses: Expense[],
  subscriptions: Subscription[],
  allIncomes: Income[],
  paymentMethods: PaymentMethod[],
  categories: Category[],
  settings: AppSettings,
  scope: BudgetScope
): MonthlySummary {
  const effectiveExpenses = getEffectiveExpensesForMonth(
    monthKey,
    allExpenses,
    subscriptions,
    paymentMethods
  );
  const scopedExpenses = filterExpensesByScope(effectiveExpenses, scope);
  const effectiveIncomes = getEffectiveIncomesForMonth(monthKey, allIncomes);

  const prevMonthKey = shiftMonthKey(monthKey, -1);
  const prevScopedExpenses = filterExpensesByScope(
    getEffectiveExpensesForMonth(prevMonthKey, allExpenses, subscriptions, paymentMethods),
    scope
  );

  const totalSpent = scopedExpenses.reduce((sum, e) => sum + e.amount, 0);
  const personalSpent = effectiveExpenses
    .filter((e) => e.isDeductedFromPersonal)
    .reduce((sum, e) => sum + e.amount, 0);
  const familyCoveredSpent = effectiveExpenses
    .filter((e) => !e.isDeductedFromPersonal)
    .reduce((sum, e) => sum + e.amount, 0);

  const subscriptionsSpent = scopedExpenses
    .filter((e) => e.source === 'subscription' || e.categoryId === 'subscriptions')
    .reduce((sum, e) => sum + e.amount, 0);

  const personalSubscriptionsSpent = effectiveExpenses
    .filter(
      (e) =>
        e.isDeductedFromPersonal &&
        (e.source === 'subscription' || e.categoryId === 'subscriptions')
    )
    .reduce((sum, e) => sum + e.amount, 0);

  const prevMonthTotalSpent = prevScopedExpenses.reduce((sum, e) => sum + e.amount, 0);
  const monthOverMonthChangePct =
    prevMonthTotalSpent > 0
      ? ((totalSpent - prevMonthTotalSpent) / prevMonthTotalSpent) * 100
      : null;

  const todayIso = getTodayISO();
  const currentMonthKey = getMonthKey(todayIso);
  const totalDays = getDaysInMonth(monthKey);
  const todayDay = Number(todayIso.split('-')[2]) || 1;
  const elapsedDays = monthKey === currentMonthKey ? Math.max(1, todayDay) : totalDays;
  const dailyAverage = totalSpent / elapsedDays;

  const totalPersonalIncome = effectiveIncomes.reduce((sum, i) => sum + i.amount, 0);
  const recurringIncomeTotal = effectiveIncomes
    .filter((i) => i.isRecurring)
    .reduce((sum, i) => sum + i.amount, 0);
  const extraIncomeTotal = totalPersonalIncome - recurringIncomeTotal;

  // Category Breakdown
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const catTotals = new Map<string, { amount: number; count: number }>();
  for (const exp of scopedExpenses) {
    const cid = catMap.has(exp.categoryId) ? exp.categoryId : FALLBACK_CATEGORY_ID;
    const prev = catTotals.get(cid) ?? { amount: 0, count: 0 };
    prev.amount += exp.amount;
    prev.count += 1;
    catTotals.set(cid, prev);
  }

  const categoryBreakdown: CategoryBreakdownItem[] = Array.from(catTotals.entries())
    .map(([categoryId, data]) => {
      const cat = catMap.get(categoryId);
      return {
        categoryId,
        name: cat?.name ?? 'Diğer',
        color: cat?.color ?? '#64748b',
        amount: Math.round(data.amount * 100) / 100,
        percentage: totalSpent > 0 ? (data.amount / totalSpent) * 100 : 0,
        count: data.count,
      };
    })
    .sort((a, b) => b.amount - a.amount);

  // Payment Method Breakdown (always across all methods for comparison)
  const pmMap = new Map(paymentMethods.map((p) => [p.id, p]));
  const pmTotals = new Map<string, { amount: number; count: number }>();
  const allTotal = effectiveExpenses.reduce((sum, e) => sum + e.amount, 0);
  for (const exp of effectiveExpenses) {
    const prev = pmTotals.get(exp.paymentMethodId) ?? { amount: 0, count: 0 };
    prev.amount += exp.amount;
    prev.count += 1;
    pmTotals.set(exp.paymentMethodId, prev);
  }

  const paymentMethodBreakdown: PaymentMethodBreakdownItem[] = Array.from(pmTotals.entries())
    .map(([pmId, data]) => {
      const pm = pmMap.get(pmId);
      return {
        paymentMethodId: pmId,
        name: pm?.name ?? 'Bilinmeyen',
        color: pm?.color ?? '#64748b',
        amount: Math.round(data.amount * 100) / 100,
        percentage: allTotal > 0 ? (data.amount / allTotal) * 100 : 0,
        count: data.count,
        deductsFromPersonalBudget: pm?.deductsFromPersonalBudget ?? true,
      };
    })
    .sort((a, b) => b.amount - a.amount);

  // Daily Spending Chart
  const dailyMap = new Map<number, { personal: number; family: number }>();
  for (let d = 1; d <= totalDays; d++) {
    dailyMap.set(d, { personal: 0, family: 0 });
  }
  for (const exp of effectiveExpenses) {
    const d = Number(exp.date.split('-')[2]) || 1;
    const entry = dailyMap.get(d);
    if (!entry) continue;
    if (exp.isDeductedFromPersonal) {
      entry.personal += exp.amount;
    } else {
      entry.family += exp.amount;
    }
  }
  const dailySpending: DailySpendPoint[] = Array.from(dailyMap.entries()).map(([day, v]) => ({
    day,
    label: String(day),
    personal: Math.round(v.personal * 100) / 100,
    family: Math.round(v.family * 100) / 100,
    total: Math.round((v.personal + v.family) * 100) / 100,
  }));

  // Investment / Savings Recommendation (STRICTLY personal cashflow, actual month totals!)
  const strategy = INVESTMENT_STRATEGIES[settings.investmentStrategy] ?? INVESTMENT_STRATEGIES.balanced;

  const personalSpentSoFar = Math.round(personalSpent * 100) / 100;
  const upcomingPersonalSubscriptions = 0;
  const projectedRemainingVariableSpend = 0;

  const currentNetBalance = Math.round((totalPersonalIncome - personalSpentSoFar) * 100) / 100;
  const estimatedMonthEndSurplus = currentNetBalance;

  let investment: InvestmentRecommendation;
  if (totalPersonalIncome <= 0) {
    investment = {
      status: 'no_income',
      strategyLabel: strategy.label,
      investRatio: strategy.investRatio,
      bufferRatio: strategy.bufferRatio,
      totalPersonalIncome: 0,
      personalSpentSoFar,
      upcomingPersonalSubscriptions,
      projectedRemainingVariableSpend,
      currentNetBalance,
      estimatedMonthEndSurplus,
      recommendedInvestment: 0,
      safetyBuffer: 0,
      headline: 'Yatırım önerisi için gelir ekle',
      explanation:
        'Gelirler sekmesinden burslarını veya ekstra girişleri eklediğinde kenara ayırabileceğin tutar burada görünür.',
    };
  } else if (estimatedMonthEndSurplus <= 0) {
    investment = {
      status: 'deficit',
      strategyLabel: strategy.label,
      investRatio: strategy.investRatio,
      bufferRatio: strategy.bufferRatio,
      totalPersonalIncome,
      personalSpentSoFar,
      upcomingPersonalSubscriptions,
      projectedRemainingVariableSpend,
      currentNetBalance,
      estimatedMonthEndSurplus,
      recommendedInvestment: 0,
      safetyBuffer: 0,
      headline: 'Bu ay yatırım payı kalmadı',
      explanation:
        'Kendi cebinden çıkan harcamalar bu ayki kişisel gelirine eşit veya üzerinde.',
    };
  } else {
    const recommendedInvestment = Math.round(estimatedMonthEndSurplus * strategy.investRatio);
    const safetyBuffer = Math.max(0, Math.round(estimatedMonthEndSurplus - recommendedInvestment));
    const isTight = recommendedInvestment < 300;
    investment = {
      status: isTight ? 'tight' : 'positive',
      strategyLabel: strategy.label,
      investRatio: strategy.investRatio,
      bufferRatio: strategy.bufferRatio,
      totalPersonalIncome,
      personalSpentSoFar,
      upcomingPersonalSubscriptions,
      projectedRemainingVariableSpend,
      currentNetBalance,
      estimatedMonthEndSurplus,
      recommendedInvestment,
      safetyBuffer,
      headline: isTight
        ? `Bu ay ${recommendedInvestment.toLocaleString('tr-TR')} ₺ kenara ayırabilirsin`
        : `Bu ay ${recommendedInvestment.toLocaleString('tr-TR')} ₺ yatırıma ayırabilirsin`,
      explanation: `Kişisel gelirinden kendi harcamaların düşüldüğünde kalan tutardan ${strategy.label.toLowerCase()} oranla ayrılır (ek kart hariç).`,
    };
  }

  const budgetTarget = settings.monthlyBudgetTarget > 0 ? settings.monthlyBudgetTarget : totalPersonalIncome;
  const budgetUsagePct = budgetTarget > 0 ? (personalSpent / budgetTarget) * 100 : null;

  return {
    monthKey,
    totalSpent: Math.round(totalSpent * 100) / 100,
    personalSpent: Math.round(personalSpent * 100) / 100,
    familyCoveredSpent: Math.round(familyCoveredSpent * 100) / 100,
    subscriptionsSpent: Math.round(subscriptionsSpent * 100) / 100,
    personalSubscriptionsSpent: Math.round(personalSubscriptionsSpent * 100) / 100,
    prevMonthTotalSpent: Math.round(prevMonthTotalSpent * 100) / 100,
    monthOverMonthChangePct,
    dailyAverage: Math.round(dailyAverage * 100) / 100,
    totalPersonalIncome: Math.round(totalPersonalIncome * 100) / 100,
    recurringIncomeTotal: Math.round(recurringIncomeTotal * 100) / 100,
    extraIncomeTotal: Math.round(extraIncomeTotal * 100) / 100,
    budgetUsagePct,
    topCategory: categoryBreakdown[0] ?? null,
    categoryBreakdown,
    paymentMethodBreakdown,
    dailySpending,
    investment,
    effectiveExpenses,
    scopedExpenses,
    effectiveIncomes,
  };
}

export interface MultiMonthTrendPoint {
  monthKey: string;
  label: string;
  normalSpend: number;
  subscriptionSpend: number;
  totalSpend: number;
  personalSpend: number;
  familySpend: number;
  personalIncome: number;
}

export function computeMultiMonthTrend(
  endMonthKey: string,
  monthCount: number,
  allExpenses: Expense[],
  subscriptions: Subscription[],
  allIncomes: Income[],
  paymentMethods: PaymentMethod[],
  scope: BudgetScope
): MultiMonthTrendPoint[] {
  const points: MultiMonthTrendPoint[] = [];

  for (let offset = -(monthCount - 1); offset <= 0; offset++) {
    const mk = shiftMonthKey(endMonthKey, offset);
    const effective = getEffectiveExpensesForMonth(mk, allExpenses, subscriptions, paymentMethods);
    const scoped = filterExpensesByScope(effective, scope);
    const incomes = getEffectiveIncomesForMonth(mk, allIncomes);

    const subSpend = scoped
      .filter((e) => e.source === 'subscription' || e.categoryId === 'subscriptions')
      .reduce((s, e) => s + e.amount, 0);
    const totalSpend = scoped.reduce((s, e) => s + e.amount, 0);
    const normalSpend = Math.max(0, totalSpend - subSpend);
    const personalSpend = effective
      .filter((e) => e.isDeductedFromPersonal)
      .reduce((s, e) => s + e.amount, 0);
    const familySpend = effective
      .filter((e) => !e.isDeductedFromPersonal)
      .reduce((s, e) => s + e.amount, 0);
    const personalIncome = incomes.reduce((s, i) => s + i.amount, 0);

    points.push({
      monthKey: mk,
      label: formatMonthLabel(mk, true),
      normalSpend: Math.round(normalSpend * 100) / 100,
      subscriptionSpend: Math.round(subSpend * 100) / 100,
      totalSpend: Math.round(totalSpend * 100) / 100,
      personalSpend: Math.round(personalSpend * 100) / 100,
      familySpend: Math.round(familySpend * 100) / 100,
      personalIncome: Math.round(personalIncome * 100) / 100,
    });
  }

  return points;
}
