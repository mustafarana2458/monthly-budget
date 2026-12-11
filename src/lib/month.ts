// Everything the dashboard needs for one month: totals, budget, pace, per-category spend.

import { committeeCalc, installmentCalc } from './calc'
import { formatMoney } from './currency'
import { FALLBACK_CATEGORY_ID } from './defaults'
import { daysBetween, daysInMonth, monthKey, monthLabel, parseISODate, toISODate, todayISO } from './dates'
import { TX_META } from './txMeta'
import type { AppData, Category, Transaction } from './types'

export function limitFor(data: AppData, cat: Category, month: string): number {
  return data.monthlyLimits[month]?.[cat.id] ?? cat.monthlyLimit
}

export interface CategorySpend {
  category: Category
  spent: number
  limit: number
  /** spent ÷ limit, or null when no limit is set */
  pct: number | null
}

export interface DayPoint {
  day: number
  spent: number
  /** Cumulative spend; null for days that have not happened yet */
  actual: number | null
  ideal: number
}

export interface MonthSummary {
  month: string
  income: number
  spent: number
  saved: number
  invested: number
  debt: number
  budget: number
  budgetSource: 'limits' | 'split' | 'none'
  left: number
  usedPct: number
  totalDays: number
  daysLeft: number
  safePerDay: number
  status: 'past' | 'current' | 'future'
  /** Planned spend by today (current month) or by month end (past) */
  paceToDate: number
  byCategory: CategorySpend[]
  daily: DayPoint[]
  transactions: Transaction[]
}

export function monthSummary(data: AppData, month: string, now = new Date()): MonthSummary {
  const txs = data.transactions.filter((t) => monthKey(t.date) === month)
  const sum = (type: Transaction['type']) => txs.filter((t) => t.type === type).reduce((s, t) => s + t.amount, 0)
  const expenses = txs.filter((t) => t.type === 'expense')
  const spent = sum('expense')

  // Per-category spend; expenses whose category no longer exists count as "Other".
  const expenseCats = data.categories.filter((c) => c.kind === 'expense')
  const known = new Set(expenseCats.map((c) => c.id))
  const spentBy = new Map<string, number>()
  for (const t of expenses) {
    const id = t.categoryId && known.has(t.categoryId) ? t.categoryId : FALLBACK_CATEGORY_ID
    spentBy.set(id, (spentBy.get(id) ?? 0) + t.amount)
  }
  const byCategory: CategorySpend[] = expenseCats.map((c) => {
    const limit = limitFor(data, c, month)
    const s = spentBy.get(c.id) ?? 0
    return { category: c, spent: s, limit, pct: limit > 0 ? s / limit : null }
  })

  // Spending budget: the sum of category limits if any are set, otherwise the Needs + Wants share of salary.
  const limitsTotal = byCategory.reduce((s, c) => s + c.limit, 0)
  const spendPercent = data.buckets.filter((b) => b.id === 'needs' || b.id === 'wants').reduce((s, b) => s + b.percent, 0)
  const splitBudget = (data.settings.monthlySalary * spendPercent) / 100
  const budget = limitsTotal > 0 ? limitsTotal : splitBudget
  const budgetSource = limitsTotal > 0 ? 'limits' : splitBudget > 0 ? 'split' : 'none'

  const [y, m] = month.split('-').map(Number)
  const totalDays = daysInMonth(y, m - 1)
  const current = monthKey(now)
  const status = month < current ? 'past' : month > current ? 'future' : 'current'
  const today = now.getDate()
  const daysLeft = status === 'current' ? totalDays - today + 1 : status === 'future' ? totalDays : 0
  const left = budget - spent
  const safePerDay = daysLeft > 0 ? Math.max(0, left) / daysLeft : 0

  const perDay = new Array(totalDays + 1).fill(0)
  for (const t of expenses) perDay[parseISODate(t.date).getDate()] += t.amount
  let running = 0
  const daily: DayPoint[] = []
  for (let d = 1; d <= totalDays; d++) {
    running += perDay[d]
    const happened = status === 'past' || (status === 'current' && d <= today)
    daily.push({ day: d, spent: perDay[d], actual: happened ? running : null, ideal: (budget * d) / totalDays })
  }

  const paceDay = status === 'current' ? today : status === 'past' ? totalDays : 0
  return {
    month,
    income: sum('income'),
    spent,
    saved: sum('saving'),
    invested: sum('investment'),
    debt: sum('debt'),
    budget,
    budgetSource,
    left,
    usedPct: budget > 0 ? spent / budget : spent > 0 ? 1 : 0,
    totalDays,
    daysLeft,
    safePerDay,
    status,
    paceToDate: (budget * paceDay) / totalDays,
    byCategory,
    daily,
    transactions: txs,
  }
}

/** Days in a row (ending today, or yesterday if nothing is logged yet today) with at least one expense logged. */
export function expenseStreak(data: AppData, now = new Date()): number {
  const days = new Set(data.transactions.filter((t) => t.type === 'expense').map((t) => t.date))
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (!days.has(toISODate(d))) d.setDate(d.getDate() - 1)
  let n = 0
  while (days.has(toISODate(d))) {
    n++
    d.setDate(d.getDate() - 1)
  }
  return n
}

// ---------- Upcoming payments ----------

export interface DueItem {
  id: string
  kind: 'recurring' | 'installment' | 'committee' | 'loan' | 'insurance'
  title: string
  subtitle: string
  emoji: string
  amount: number
  date: string
  daysUntil: number
  direction: 'in' | 'out'
}

export { daysBetween }

/** Bills, installments, committee and loan payments due within `withinDays` (overdue ones included). */
export function upcomingItems(data: AppData, withinDays = 7, today = todayISO()): DueItem[] {
  const items: DueItem[] = []
  const push = (item: Omit<DueItem, 'daysUntil'>) => {
    const daysUntil = daysBetween(today, item.date)
    if (daysUntil <= withinDays) items.push({ ...item, daysUntil })
  }

  for (const r of data.recurring) {
    const c = r.categoryId ? data.categories.find((x) => x.id === r.categoryId) : undefined
    push({
      id: `rec-${r.id}`,
      kind: 'recurring',
      title: r.name,
      subtitle: `${r.frequency[0].toUpperCase()}${r.frequency.slice(1)} ${r.type === 'income' ? 'income' : 'bill'}`,
      emoji: c?.emoji ?? TX_META[r.type].emoji,
      amount: r.amount,
      date: r.nextDueDate,
      direction: r.type === 'income' ? 'in' : 'out',
    })
  }
  for (const i of data.installments) {
    const calc = installmentCalc(i)
    if (calc.nextDue) push({ id: `inst-${i.id}`, kind: 'installment', title: i.item, subtitle: `Installment ${i.paid + 1} of ${i.count}`, emoji: '🧾', amount: calc.installmentAmount, date: calc.nextDue, direction: 'out' })
  }
  for (const c of data.committees) {
    const calc = committeeCalc(c)
    if (calc.nextDue) push({ id: `bc-${c.id}`, kind: 'committee', title: c.name, subtitle: `Committee month ${c.paidMonths + 1} of ${c.members}`, emoji: '🤝', amount: c.monthlyContribution, date: calc.nextDue, direction: 'out' })
  }
  for (const l of data.loans) {
    if (l.status !== 'active' || !l.nextDueDate || l.monthlyPayment <= 0) continue
    const taken = l.direction === 'taken'
    push({
      id: `loan-${l.id}`,
      kind: 'loan',
      title: taken ? `Pay ${l.party}` : `${l.party}'s repayment`,
      subtitle: taken ? 'Loan repayment' : 'Loan given',
      emoji: taken ? '🏦' : '🤲',
      amount: l.monthlyPayment,
      date: l.nextDueDate,
      direction: taken ? 'out' : 'in',
    })
  }
  for (const p of data.insurance) {
    if (p.status !== 'active' || !p.nextDueDate || p.premium <= 0) continue
    push({ id: `ins-${p.id}`, kind: 'insurance', title: p.name, subtitle: 'Insurance premium', emoji: '🛡️', amount: p.premium, date: p.nextDueDate, direction: 'out' })
  }
  return items.sort((a, b) => a.date.localeCompare(b.date))
}

export function dueLabel(daysUntil: number): string {
  if (daysUntil < -1) return `${-daysUntil} days overdue`
  if (daysUntil === -1) return '1 day overdue'
  if (daysUntil === 0) return 'Due today'
  if (daysUntil === 1) return 'Due tomorrow'
  return `Due in ${daysUntil} days`
}

// ---------- Smart alerts ----------

export interface Alert {
  id: string
  tone: 'bad' | 'warn' | 'good' | 'info'
  emoji: string
  text: string
}

export function smartAlerts(data: AppData, s: MonthSummary, upcoming: DueItem[]): Alert[] {
  const cur = data.settings.currency
  const money = (n: number) => formatMoney(Math.round(n), cur)
  const alerts: Alert[] = []

  if (s.budgetSource === 'none') {
    alerts.push({ id: 'no-budget', tone: 'info', emoji: '💡', text: 'Add your salary in Settings to get a monthly spending budget.' })
  }

  for (const c of s.byCategory) {
    if (c.pct === null || c.spent === 0) continue
    if (c.pct > 1) alerts.push({ id: `over-${c.category.id}`, tone: 'bad', emoji: c.category.emoji, text: `${c.category.name} is over its limit by ${money(c.spent - c.limit)}` })
    else if (c.pct >= 0.8) alerts.push({ id: `near-${c.category.id}`, tone: 'warn', emoji: c.category.emoji, text: `${c.category.name} is at ${Math.round(c.pct * 100)}% of its limit` })
  }

  if (s.status === 'current') {
    for (const u of upcoming.filter((x) => x.daysUntil <= 3)) {
      const what = u.kind === 'recurring' && !/\bbill$/i.test(u.title.trim()) ? `${u.title} bill` : u.title
      alerts.push({
        id: `due-${u.id}`,
        tone: u.daysUntil < 0 ? 'bad' : 'warn',
        emoji: u.emoji,
        text: u.daysUntil < 0 ? `${what} is ${dueLabel(u.daysUntil).toLowerCase()}` : `${what} ${dueLabel(u.daysUntil).replace('Due', 'due')}`,
      })
    }
    for (const c of data.committees) {
      if (committeeCalc(c).isMyTurn) alerts.push({ id: `turn-${c.id}`, tone: 'good', emoji: '🎉', text: `It's your turn to receive the ${c.name} committee this month!` })
    }
  }

  if (s.budget > 0 && s.status !== 'future') {
    if (s.left < 0) {
      alerts.push({ id: 'over-budget', tone: 'bad', emoji: '🚨', text: `You're ${money(-s.left)} over ${s.status === 'past' ? `your ${monthLabel(s.month, 'short')}` : "this month's"} budget` })
    } else if (s.status === 'past') {
      alerts.push({ id: 'month-under', tone: 'good', emoji: '🎉', text: `You finished ${monthLabel(s.month)} ${money(s.left)} under budget` })
    } else if (s.spent > 0) {
      const diff = s.paceToDate - s.spent
      if (diff >= 0) alerts.push({ id: 'pace-good', tone: 'good', emoji: '✨', text: `You're ${money(diff)} under budget — nice!` })
      else alerts.push({ id: 'pace-bad', tone: 'warn', emoji: '🐢', text: `You're ${money(-diff)} ahead of your planned pace — slow down a little` })
    }
  }

  const order = { bad: 0, warn: 1, good: 2, info: 3 }
  return alerts.sort((a, b) => order[a.tone] - order[b.tone])
}
