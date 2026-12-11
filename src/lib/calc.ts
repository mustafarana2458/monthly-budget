// Auto-calculated fields from the data model (same formulas as the Excel planner).

import { addMonths, daysInMonth } from './dates'
import type { AppData, Bucket, Committee, Installment, Investment, Loan } from './types'

export const bucketTotal = (buckets: Bucket[]) => buckets.reduce((s, b) => s + (Number(b.percent) || 0), 0)
export const bucketAmount = (salary: number, percent: number) => Math.round((salary * percent) / 100)

export function investmentCalc(i: Investment) {
  const totalCost = i.units * i.buyPrice + i.fees
  const currentValue = i.units * i.currentPrice
  const gainLoss = currentValue - totalCost
  const returnPct = totalCost > 0 ? (gainLoss / totalCost) * 100 : 0
  return { totalCost, currentValue, gainLoss, returnPct }
}

export function loanOutstanding(l: Loan): number {
  return l.status === 'closed' ? 0 : Math.max(0, l.principal - l.repaid)
}

export function installmentCalc(i: Installment) {
  const financed = Math.max(0, i.totalAmount - i.downPayment)
  const installmentAmount = i.count > 0 ? financed / i.count : 0
  const remainingCount = Math.max(0, i.count - i.paid)
  const balance = installmentAmount * remainingCount
  const nextDue = remainingCount > 0 && i.startDate ? addMonths(i.startDate, i.paid) : null
  return { installmentAmount, remainingCount, balance, nextDue }
}

/** Due day of a committee, falling back to the start date's day for data saved before v3. */
export const committeeDueDay = (c: Pick<Committee, 'dueDay' | 'startDate'>) => c.dueDay || (c.startDate ? Number(c.startDate.slice(8, 10)) : 1) || 1

/** Date of payment number `index` (0-based): start month + index months, on the due day (clamped). */
export function committeePaymentDate(c: Pick<Committee, 'dueDay' | 'startDate'>, index: number): string {
  const first = addMonths(`${c.startDate.slice(0, 7)}-01`, index)
  const [y, m] = first.split('-').map(Number)
  const day = Math.min(committeeDueDay(c), daysInMonth(y, m - 1))
  return `${first.slice(0, 7)}-${String(day).padStart(2, '0')}`
}

/** Default end date: the last (members-th) payment. */
export const committeeDefaultEnd = (c: Pick<Committee, 'dueDay' | 'startDate' | 'members'>) => committeePaymentDate(c, Math.max(0, c.members - 1))

export function committeeCalc(c: Committee, today = new Date()) {
  const totalPot = c.monthlyContribution * c.members
  const amountPaid = c.monthlyContribution * c.paidMonths
  const remaining = Math.max(0, totalPot - amountPaid)
  const remainingMonths = Math.max(0, c.members - c.paidMonths)
  const valid = !!c.startDate
  const myTurnDate = valid ? committeePaymentDate(c, c.myTurnMonth - 1) : null
  const ym = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`
  const isMyTurn = !!myTurnDate && myTurnDate.slice(0, 7) === ym
  const nextDue = remainingMonths > 0 && valid ? committeePaymentDate(c, c.paidMonths) : null
  const endDate = c.endDate || (valid ? committeeDefaultEnd(c) : null)
  return { totalPot, amountPaid, remaining, remainingMonths, myTurnDate, isMyTurn, nextDue, endDate }
}

/** Net cash moved by transactions (up to and including `asOf`, if given): income in, everything else out. */
export function cashFlow(data: AppData, asOf?: string): number {
  return data.transactions.reduce((s, t) => (asOf && t.date > asOf ? s : s + (t.type === 'income' ? t.amount : -t.amount)), 0)
}

/**
 * cash + savings + investments + assets + loans given − loans taken − installment balances − committee dues.
 * Money logged as "Saving" leaves spending cash but is still yours, so it is counted separately.
 * Invested money counts only via the Investments register (current value): an "Investment"
 * transaction is cash leaving to buy it, so the same money is never counted twice.
 * Loans marked cashMoved shift their principal through cash (lent: cash out, borrowed: cash in),
 * so adding a loan leaves net worth unchanged; repayments then move cash and the balance equally.
 * Committees: contributions are Saving transactions. When the pot is received, the whole pot
 * enters cash, the contributions already paid leave savings, and any contributions still owed
 * become "committee dues" (a liability), so receiving the pot never changes net worth.
 *
 * `asOf` ("YYYY-MM-DD") rebuilds cash and savings as they stood on that date (transactions,
 * loans and received pots dated after it are left out). The registers keep no history, so
 * investments, installments and loan balances always use today's values.
 */
export function netWorth(data: AppData, asOf?: string) {
  const loans = asOf ? data.loans.filter((l) => !l.date || l.date <= asOf) : data.loans
  const loanCash = loans.reduce((s, l) => (l.cashMoved ? s + (l.direction === 'taken' ? l.principal : -l.principal) : s), 0)
  let potCash = 0
  let potFromSavings = 0
  let committeeDues = 0
  for (const c of data.committees) {
    if (!c.potReceivedDate || (asOf && c.potReceivedDate > asOf)) continue
    const { totalPot, amountPaid } = committeeCalc(c)
    potCash += totalPot
    potFromSavings += Math.min(totalPot, amountPaid)
    committeeDues += Math.max(0, totalPot - amountPaid)
  }
  const cash = data.settings.openingBalance + cashFlow(data, asOf) + loanCash + potCash
  const savings = data.transactions.filter((t) => t.type === 'saving' && (!asOf || t.date <= asOf)).reduce((s, t) => s + t.amount, 0) - potFromSavings
  const investments = data.investments.reduce((s, i) => s + investmentCalc(i).currentValue, 0)
  const assets = data.assets.reduce((s, a) => s + a.value, 0)
  const loansGiven = loans.filter((l) => l.direction === 'given').reduce((s, l) => s + loanOutstanding(l), 0)
  const loansTaken = loans.filter((l) => l.direction === 'taken').reduce((s, l) => s + loanOutstanding(l), 0)
  const installments = data.installments.reduce((s, i) => s + installmentCalc(i).balance, 0)
  return {
    cash,
    savings,
    investments,
    assets,
    loansGiven,
    loansTaken,
    installments,
    committeeDues,
    total: cash + savings + investments + assets + loansGiven - loansTaken - installments - committeeDues,
  }
}
