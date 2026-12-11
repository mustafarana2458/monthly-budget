// Reminders: one model for every kind of due payment, independent of how it is delivered
// (in-app list, calendar file, browser notification today; server push later).

import { committeeCalc, installmentCalc, loanOutstanding } from '../lib/calc'
import { addDays, daysBetween } from '../lib/dates'
import { FREQUENCY_LABEL, FREQUENCY_MONTHS } from '../lib/wealth'
import { TX_META } from '../lib/txMeta'
import type { AppData, Frequency, ReminderOffset } from '../lib/types'

export type ReminderKind = 'recurring' | 'installment' | 'loan' | 'committee' | 'insurance'

/** Calendar repeat rule. `count` limits finite schedules (installments, committees, loans). */
export interface Repeat {
  freq: 'MONTHLY' | 'YEARLY'
  interval: number
  count?: number
  label: string
}

export type ReminderStatus = 'overdue' | 'due' | 'upcoming'

export interface Reminder {
  /** Stable per occurrence: kind:item:dueDate. A new occurrence gets a new id. */
  id: string
  /** Stable per item (used as the calendar event UID). */
  seriesId: string
  kind: ReminderKind
  itemId: string
  title: string
  detail: string
  emoji: string
  amount: number
  direction: 'in' | 'out'
  dueDate: string
  /** dueDate − offset days */
  remindOn: string
  offset: ReminderOffset
  /** Days from today to the due date (negative = overdue) */
  daysUntil: number
  status: ReminderStatus
  repeat: Repeat | null
}

export const OFFSET_LABEL: Record<ReminderOffset, string> = { 0: 'On the due date', 1: '1 day before', 3: '3 days before', 7: '7 days before' }

export const KIND_LABEL: Record<ReminderKind, string> = {
  recurring: 'Recurring',
  installment: 'Installment',
  loan: 'Loan',
  committee: 'Committee',
  insurance: 'Insurance',
}

export function frequencyRepeat(f: Frequency, count?: number): Repeat {
  const months = FREQUENCY_MONTHS[f]
  return months === 12 ? { freq: 'YEARLY', interval: 1, count, label: FREQUENCY_LABEL[f] } : { freq: 'MONTHLY', interval: months, count, label: FREQUENCY_LABEL[f] }
}

type Draft = Omit<Reminder, 'id' | 'seriesId' | 'remindOn' | 'daysUntil' | 'status'>

/**
 * Every item that has a reminder switched on, with its next due date.
 * Pass `all: true` to include items whose reminder is off (used by "Add to calendar" everywhere).
 */
export function collectReminders(data: AppData, today: string, opts: { all?: boolean } = {}): Reminder[] {
  const out: Reminder[] = []
  const on = (offset: ReminderOffset | null | undefined) => opts.all || (offset !== null && offset !== undefined)
  const add = (d: Draft) => {
    const remindOn = addDays(d.dueDate, -d.offset)
    const daysUntil = daysBetween(today, d.dueDate)
    const status: ReminderStatus = daysUntil < 0 ? 'overdue' : today >= remindOn ? 'due' : 'upcoming'
    out.push({ ...d, id: `${d.kind}:${d.itemId}:${d.dueDate}`, seriesId: `${d.kind}-${d.itemId}`, remindOn, daysUntil, status })
  }

  for (const r of data.recurring) {
    if (!on(r.reminder) || !r.nextDueDate) continue
    const c = r.categoryId ? data.categories.find((x) => x.id === r.categoryId) : undefined
    add({
      kind: 'recurring',
      itemId: r.id,
      title: r.name,
      detail: `${FREQUENCY_LABEL[r.frequency]} ${r.type === 'income' ? 'income' : TX_META[r.type].label.toLowerCase()}`,
      emoji: c?.emoji ?? TX_META[r.type].emoji,
      amount: r.amount,
      direction: r.type === 'income' ? 'in' : 'out',
      dueDate: r.nextDueDate,
      offset: r.reminder ?? 0,
      repeat: frequencyRepeat(r.frequency),
    })
  }

  for (const i of data.installments) {
    const k = installmentCalc(i)
    if (!on(i.reminder) || !k.nextDue) continue
    add({
      kind: 'installment',
      itemId: i.id,
      title: i.item,
      detail: `Installment ${i.paid + 1} of ${i.count}`,
      emoji: '🧾',
      amount: k.installmentAmount,
      direction: 'out',
      dueDate: k.nextDue,
      offset: i.reminder ?? 0,
      repeat: { freq: 'MONTHLY', interval: 1, count: k.remainingCount, label: `Monthly, ${k.remainingCount} left` },
    })
  }

  for (const l of data.loans) {
    if (!on(l.reminder) || l.status !== 'active' || !l.nextDueDate || l.monthlyPayment <= 0) continue
    const taken = l.direction === 'taken'
    const left = Math.ceil(loanOutstanding(l) / l.monthlyPayment)
    if (left <= 0) continue
    add({
      kind: 'loan',
      itemId: l.id,
      title: taken ? `Pay ${l.party}` : `${l.party}'s repayment`,
      detail: taken ? 'Loan repayment' : 'Loan given: repayment due',
      emoji: taken ? '🏦' : '🤲',
      amount: l.monthlyPayment,
      direction: taken ? 'out' : 'in',
      dueDate: l.nextDueDate,
      offset: l.reminder ?? 0,
      repeat: { freq: 'MONTHLY', interval: 1, count: left, label: `Monthly, about ${left} left` },
    })
  }

  for (const c of data.committees) {
    const k = committeeCalc(c)
    if (!on(c.reminder) || !k.nextDue) continue
    add({
      kind: 'committee',
      itemId: c.id,
      title: c.name,
      detail: `Committee payment ${c.paidMonths + 1} of ${c.members}`,
      emoji: '🤝',
      amount: c.monthlyContribution,
      direction: 'out',
      dueDate: k.nextDue,
      offset: c.reminder ?? 0,
      repeat: { freq: 'MONTHLY', interval: 1, count: k.remainingMonths, label: `Monthly, ${k.remainingMonths} left` },
    })
  }

  for (const p of data.insurance) {
    if (!on(p.reminder) || p.status !== 'active' || !p.nextDueDate) continue
    add({
      kind: 'insurance',
      itemId: p.id,
      title: p.name,
      detail: `${FREQUENCY_LABEL[p.frequency]} premium${p.insurer ? ` · ${p.insurer}` : ''}`,
      emoji: '🛡️',
      amount: p.premium,
      direction: 'out',
      dueDate: p.nextDueDate,
      offset: p.reminder ?? 0,
      repeat: frequencyRepeat(p.frequency),
    })
  }

  const rank: Record<ReminderStatus, number> = { overdue: 0, due: 1, upcoming: 2 }
  return out.sort((a, b) => rank[a.status] - rank[b.status] || a.dueDate.localeCompare(b.dueDate))
}

/** Reminders that need attention now: overdue, or inside their reminder window. */
export const activeReminders = (list: Reminder[]) => list.filter((r) => r.status !== 'upcoming')

export function reminderWhen(r: Pick<Reminder, 'daysUntil'>): string {
  const d = r.daysUntil
  if (d < -1) return `${-d} days overdue`
  if (d === -1) return '1 day overdue'
  if (d === 0) return 'Due today'
  if (d === 1) return 'Due tomorrow'
  return `Due in ${d} days`
}
