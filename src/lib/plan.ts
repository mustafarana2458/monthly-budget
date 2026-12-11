// Plan vs Actual: compares the salary split and category limits with what really happened in a month.

import { bucketAmount } from './calc'
import type { MonthSummary } from './month'
import type { AppData } from './types'

/**
 * Spending rows: on-track (< 80% used), warning (80–100%), over (> 100%), no-plan (spent without a limit).
 * Goal rows (savings, investment, debt): met (reached the planned amount) or behind.
 */
export type PlanStatus = 'on-track' | 'warning' | 'over' | 'no-plan' | 'met' | 'behind'

export interface PlanRow {
  id: string
  label: string
  emoji?: string
  color: string
  kind: 'spend' | 'goal'
  budget: number
  actual: number
  /** Positive is good: under budget for spending, ahead of plan for goals. */
  variance: number
  status: PlanStatus
}

/** Buckets that are targets to reach rather than limits to stay under, and the transaction type that fills them. */
const GOAL_BUCKETS: Record<string, 'saved' | 'invested' | 'debt'> = { savings: 'saved', investment: 'invested', debt: 'debt' }

export function spendStatus(budget: number, actual: number): PlanStatus {
  if (budget <= 0) return actual > 0 ? 'no-plan' : 'on-track'
  const pct = actual / budget
  if (pct > 1) return 'over'
  if (pct >= 0.8) return 'warning'
  return 'on-track'
}

export function bucketRows(data: AppData, s: MonthSummary): PlanRow[] {
  const salary = data.settings.monthlySalary
  return data.buckets.map((b) => {
    const budget = bucketAmount(salary, b.percent)
    const goalKey = GOAL_BUCKETS[b.id]
    if (goalKey) {
      const actual = s[goalKey]
      return { id: b.id, label: b.name, color: b.color, kind: 'goal', budget, actual, variance: actual - budget, status: actual >= budget ? 'met' : 'behind' }
    }
    const actual = s.byCategory.filter((c) => c.category.bucketId === b.id).reduce((sum, c) => sum + c.spent, 0)
    return { id: b.id, label: b.name, color: b.color, kind: 'spend', budget, actual, variance: budget - actual, status: spendStatus(budget, actual) }
  })
}

export function categoryRows(s: MonthSummary): PlanRow[] {
  return s.byCategory
    .filter((c) => c.limit > 0 || c.spent > 0)
    .map((c) => ({
      id: c.category.id,
      label: c.category.name,
      emoji: c.category.emoji,
      color: c.category.color,
      kind: 'spend' as const,
      budget: c.limit,
      actual: c.spent,
      variance: c.limit - c.spent,
      status: spendStatus(c.limit, c.spent),
    }))
}

export const STATUS_META: Record<PlanStatus, { label: string; className: string }> = {
  'on-track': { label: 'On track', className: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
  warning: { label: 'Warning', className: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300' },
  over: { label: 'Over', className: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300' },
  'no-plan': { label: 'No limit', className: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' },
  met: { label: 'Target met', className: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
  behind: { label: 'Behind', className: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300' },
}
