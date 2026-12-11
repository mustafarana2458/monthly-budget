// Month-end wrap-up: the numbers behind the summary card and the "ended under budget" confetti.

import { addMonths, monthKey } from './dates'
import { monthSummary } from './month'
import { trackingStart } from './reports'
import type { AppData, Category } from './types'

export interface MonthEndStats {
  month: string
  income: number
  spent: number
  budget: number
  /** Saved + invested */
  put: number
  /** Saved + invested as a share of income (0–1), null without income */
  savedPct: number | null
  /** budget − spent (positive = under budget) */
  under: number
  underBudget: boolean
  topCategory: { category: Category; spent: number } | null
  transactions: number
}

export function monthEndStats(data: AppData, month: string, now = new Date()): MonthEndStats {
  const s = monthSummary(data, month, now)
  const put = s.saved + s.invested
  const top = [...s.byCategory].sort((a, b) => b.spent - a.spent)[0]
  return {
    month,
    income: s.income,
    spent: s.spent,
    budget: s.budget,
    put,
    savedPct: s.income > 0 ? put / s.income : null,
    under: s.budget - s.spent,
    underBudget: s.budget > 0 && s.spent > 0 && s.spent <= s.budget,
    topCategory: top && top.spent > 0 ? { category: top.category, spent: top.spent } : null,
    transactions: s.transactions.length,
  }
}

export const previousMonth = (now = new Date()) => monthKey(addMonths(`${monthKey(now)}-01`, -1))

/** True if the month was tracked and has something worth summarizing. */
export function hasMonthEnd(data: AppData, month: string, now = new Date()): boolean {
  if (month >= monthKey(now) || month < trackingStart(data)) return false
  return data.transactions.some((t) => t.date.startsWith(month))
}

/**
 * The last finished month to celebrate, if it ended under budget and hasn't been checked yet.
 * Returns the month to mark as checked either way, so the check runs once per month.
 */
export function pendingCelebration(data: AppData, now = new Date()): { month: string; stats: MonthEndStats | null } | null {
  const month = previousMonth(now)
  if (data.meta.monthEndChecked && data.meta.monthEndChecked >= month) return null
  if (!hasMonthEnd(data, month, now)) return null
  const stats = monthEndStats(data, month, now)
  return { month, stats: stats.underBudget ? stats : null }
}
