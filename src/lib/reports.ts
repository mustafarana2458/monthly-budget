// Yearly view: the Excel "Monthly Plan" (planned vs actual cash flow, closing cash, net worth)
// and the "Category Budget" (annual budget vs actual per category).

import { bucketAmount, netWorth } from './calc'
import { daysInMonth, monthKey, todayISO } from './dates'
import { limitFor, monthSummary } from './month'
import { spendStatus, type PlanStatus } from './plan'
import type { AppData, Category } from './types'

export interface MonthRow {
  month: string // "YYYY-MM"
  status: 'past' | 'current' | 'future'
  /** False for months before the user started tracking: their actuals are not real zeros. */
  tracked: boolean
  planIncome: number
  planExpense: number
  planSavings: number
  planInvestment: number
  planDebt: number
  planNet: number
  income: number
  expense: number
  savings: number
  investment: number
  debt: number
  /** income − (expense + savings + investment + debt) */
  net: number
  /** net − planNet: positive means more cash left than planned */
  variance: number
  /** Cash at month end (null for future months). */
  closingCash: number | null
  /** Net worth at month end (null for future months). */
  netWorth: number | null
}

export interface YearTotals {
  planIncome: number
  planNet: number
  income: number
  expense: number
  savings: number
  investment: number
  debt: number
  net: number
  variance: number
}

/** First month with any data: the earlier of the first transaction and the day the app was set up. */
export function trackingStart(data: AppData): string {
  const created = data.settings.createdAt ? monthKey(data.settings.createdAt.slice(0, 10)) : monthKey(new Date())
  const firstTx = data.transactions.reduce<string | null>((min, t) => (min === null || t.date < min ? t.date : min), null)
  return firstTx && monthKey(firstTx) < created ? monthKey(firstTx) : created
}

/** Years worth offering in the year picker: from the first tracked year to this year. */
export function reportYears(data: AppData, now = new Date()): number[] {
  const first = Number(trackingStart(data).slice(0, 4))
  const last = Math.max(now.getFullYear(), ...data.transactions.map((t) => Number(t.date.slice(0, 4))))
  const years: number[] = []
  for (let y = Math.min(first, last); y <= last; y++) years.push(y)
  return years
}

const monthEnd = (month: string) => {
  const [y, m] = month.split('-').map(Number)
  return `${month}-${String(daysInMonth(y, m - 1)).padStart(2, '0')}`
}

export function yearReport(data: AppData, year: number, now = new Date()): { rows: MonthRow[]; totals: YearTotals } {
  const salary = data.settings.monthlySalary
  const bucket = (id: string) => bucketAmount(salary, data.buckets.find((b) => b.id === id)?.percent ?? 0)
  const start = trackingStart(data)
  const today = todayISO()

  const rows: MonthRow[] = []
  for (let m = 1; m <= 12; m++) {
    const month = `${year}-${String(m).padStart(2, '0')}`
    const s = monthSummary(data, month, now)
    const planIncome = salary
    const planExpense = Math.round(s.budget)
    const planSavings = bucket('savings')
    const planInvestment = bucket('investment')
    const planDebt = bucket('debt')
    const planNet = planIncome - planExpense - planSavings - planInvestment - planDebt
    const net = s.income - s.spent - s.saved - s.invested - s.debt
    const tracked = month >= start
    const known = s.status !== 'future'
    // The current month uses today's full picture so it matches the dashboard exactly.
    const nw = known ? netWorth(data, s.status === 'current' && monthEnd(month) >= today ? undefined : monthEnd(month)) : null
    rows.push({
      month,
      status: s.status,
      tracked,
      planIncome,
      planExpense,
      planSavings,
      planInvestment,
      planDebt,
      planNet,
      income: s.income,
      expense: s.spent,
      savings: s.saved,
      investment: s.invested,
      debt: s.debt,
      net,
      variance: net - planNet,
      closingCash: nw ? nw.cash : null,
      netWorth: nw ? nw.total : null,
    })
  }

  // Totals cover the months that have happened and were tracked, so the plan is compared like for like.
  const counted = rows.filter((r) => r.tracked && r.status !== 'future')
  const sum = (k: keyof MonthRow) => counted.reduce((s, r) => s + (r[k] as number), 0)
  return {
    rows,
    totals: {
      planIncome: sum('planIncome'),
      planNet: sum('planNet'),
      income: sum('income'),
      expense: sum('expense'),
      savings: sum('savings'),
      investment: sum('investment'),
      debt: sum('debt'),
      net: sum('net'),
      variance: sum('variance'),
    },
  }
}

export interface CategoryYearRow {
  category: Category
  /** Sum of all 12 monthly limits */
  annualBudget: number
  /** Limits of the tracked months that have started, so the comparison is like for like */
  budget: number
  actual: number
  variance: number
  status: PlanStatus
}

/**
 * Annual budget (sum of the 12 monthly limits) and, for the verdict, the budget of the tracked
 * months so far, vs actual spend per expense category.
 */
export function categoryYear(data: AppData, year: number, now = new Date()): CategoryYearRow[] {
  const prefix = `${year}-`
  const start = trackingStart(data)
  const current = monthKey(now)
  const expenses = data.transactions.filter((t) => t.type === 'expense' && t.date.startsWith(prefix))
  return data.categories
    .filter((c) => c.kind === 'expense')
    .map((c) => {
      let annualBudget = 0
      let budget = 0
      for (let m = 1; m <= 12; m++) {
        const month = `${year}-${String(m).padStart(2, '0')}`
        const limit = limitFor(data, c, month)
        annualBudget += limit
        if (month >= start && month <= current) budget += limit
      }
      const actual = expenses.filter((t) => t.categoryId === c.id).reduce((s, t) => s + t.amount, 0)
      return { category: c, annualBudget, budget, actual, variance: budget - actual, status: spendStatus(budget, actual) }
    })
    .filter((r) => r.annualBudget > 0 || r.actual > 0)
    .sort((a, b) => b.actual - a.actual)
}
