// Actions for Goals & Wealth that touch more than one collection (e.g. "Mark paid" creates a
// transaction AND moves a due date). Each is a pure function AppData -> AppData so it can run
// inside one store update, and returns the id of any transaction it created (for Undo).
//
// Net worth rule (see netWorth in calc.ts), so no money is ever counted twice:
// - Transactions move cash. Expense/Debt/Investment/Saving transactions all reduce spending cash.
// - "Saving" transactions are added back as savings (still yours).
// - Invested money counts ONLY through the Investments register (current value). An "Investment"
//   transaction just records cash leaving to buy it; it never adds to net worth by itself.
// - Goal "saved" balances are progress tracking only; the money itself is counted via Saving transactions.

import { installmentCalc } from './calc'
import { FALLBACK_CATEGORY_ID, FALLBACK_INCOME_CATEGORY_ID } from './defaults'
import { addMonths, todayISO } from './dates'
import { uid } from './id'
import type { AppData, Frequency, InsurancePolicy, Investment, PaymentMethod, Transaction, TxType } from './types'

export const FREQUENCY_MONTHS: Record<Frequency, number> = { monthly: 1, quarterly: 3, 'half-yearly': 6, yearly: 12 }
export const FREQUENCY_LABEL: Record<Frequency, string> = { monthly: 'Monthly', quarterly: 'Quarterly', 'half-yearly': 'Half-yearly', yearly: 'Yearly' }

export type CollectionKey = 'recurring' | 'goals' | 'investments' | 'loans' | 'installments' | 'committees' | 'insurance'

interface Result {
  data: AppData
  txId: string | null
}

function makeTx(type: TxType, amount: number, method: PaymentMethod, note: string, categoryId: string | null = null, date = todayISO()): Transaction {
  return { id: uid(), date, type, categoryId, amount: Math.round(amount * 100) / 100, method, note, createdAt: new Date().toISOString() }
}

function withTx(d: AppData, tx: Transaction | null): Result {
  if (!tx || tx.amount <= 0) return { data: d, txId: null }
  return { data: { ...d, transactions: [...d.transactions, tx], meta: { ...d.meta, lastMethod: tx.method } }, txId: tx.id }
}

/** Log the recurring item as a transaction dated today and move its due date forward one period. */
export function markRecurringPaid(d: AppData, id: string): Result {
  const r = d.recurring.find((x) => x.id === id)
  if (!r) return { data: d, txId: null }
  const next = { ...d, recurring: d.recurring.map((x) => (x.id === id ? { ...x, nextDueDate: addMonths(x.nextDueDate, FREQUENCY_MONTHS[x.frequency]) } : x)) }
  return withTx(next, makeTx(r.type, r.amount, r.method, r.name, r.categoryId))
}

/** Add money to a savings goal, optionally logging it as a Saving transaction. */
export function addToGoal(d: AppData, id: string, amount: number, logTx: boolean, method: PaymentMethod): Result {
  const g = d.goals.find((x) => x.id === id)
  if (!g || amount <= 0) return { data: d, txId: null }
  const next = { ...d, goals: d.goals.map((x) => (x.id === id ? { ...x, saved: x.saved + amount } : x)) }
  return withTx(next, logTx ? makeTx('saving', amount, method, `Goal: ${g.name}`) : null)
}

/** Add a holding, optionally logging its total cost as an Investment transaction (cash out). */
export function addInvestment(d: AppData, inv: Investment, logTx: boolean, method: PaymentMethod): Result {
  const next = { ...d, investments: [...d.investments, inv] }
  const cost = inv.units * inv.buyPrice + inv.fees
  return withTx(next, logTx ? makeTx('investment', cost, method, `Bought ${inv.name}`) : null)
}

/** Pay the next installment: count it as paid and log a Debt Payment transaction. */
export function payInstallment(d: AppData, id: string, method: PaymentMethod): Result {
  const i = d.installments.find((x) => x.id === id)
  if (!i || i.paid >= i.count) return { data: d, txId: null }
  const amount = installmentCalc(i).installmentAmount
  const next = { ...d, installments: d.installments.map((x) => (x.id === id ? { ...x, paid: x.paid + 1 } : x)) }
  return withTx(next, makeTx('debt', amount, method, `Installment: ${i.item} (${i.paid + 1}/${i.count})`))
}

/** Pay this month's committee contribution: logged as a Saving, since the pot comes back to you. */
export function payCommittee(d: AppData, id: string, method: PaymentMethod): Result {
  const c = d.committees.find((x) => x.id === id)
  if (!c || c.paidMonths >= c.members) return { data: d, txId: null }
  const next = { ...d, committees: d.committees.map((x) => (x.id === id ? { ...x, paidMonths: x.paidMonths + 1 } : x)) }
  return withTx(next, makeTx('saving', c.monthlyContribution, method, `Committee: ${c.name} (${c.paidMonths + 1}/${c.members})`))
}

/**
 * Mark the committee pot as received (or un-receive it). No transaction is logged: the pot is your
 * own saved money coming back, so netWorth moves it from Savings (and future dues) into Cash.
 */
export function receiveCommitteePot(d: AppData, id: string, date: string | null = todayISO()): Result {
  return { data: { ...d, committees: d.committees.map((x) => (x.id === id ? { ...x, potReceivedDate: date } : x)) }, txId: null }
}

/**
 * Record a loan payment. Loans taken: you pay -> Debt Payment transaction.
 * Loans given: you are repaid -> Income transaction ("Other Income").
 * Either way the outstanding balance drops by the same amount, so net worth is unchanged.
 */
export function recordLoanPayment(d: AppData, id: string, amount: number, method: PaymentMethod): Result {
  const l = d.loans.find((x) => x.id === id)
  if (!l || amount <= 0) return { data: d, txId: null }
  const repaid = Math.min(l.principal, l.repaid + amount)
  const closed = repaid >= l.principal
  const next = {
    ...d,
    loans: d.loans.map((x) =>
      x.id === id ? { ...x, repaid, status: closed ? ('closed' as const) : x.status, nextDueDate: closed ? null : x.nextDueDate ? addMonths(x.nextDueDate, 1) : null } : x,
    ),
  }
  const tx =
    l.direction === 'taken'
      ? makeTx('debt', amount, method, `Loan repayment to ${l.party}`)
      : makeTx('income', amount, method, `Loan repayment from ${l.party}`, d.categories.some((c) => c.id === FALLBACK_INCOME_CATEGORY_ID) ? FALLBACK_INCOME_CATEGORY_ID : null)
  return withTx(next, tx)
}

/** Total logged as "Investment" transactions, to compare with what is in the register. */
export function investedViaTransactions(d: AppData): number {
  return d.transactions.filter((t) => t.type === 'investment').reduce((s, t) => s + t.amount, 0)
}

/** Premium amount per year for a policy (0 unless active). */
export function yearlyPremium(p: InsurancePolicy): number {
  return p.status === 'active' ? p.premium * (12 / FREQUENCY_MONTHS[p.frequency]) : 0
}

/** Pay a premium: log an Expense in the Insurance category and move the next due date forward one period. */
export function payPremium(d: AppData, id: string, method: PaymentMethod): Result {
  const p = d.insurance.find((x) => x.id === id)
  if (!p || p.premium <= 0) return { data: d, txId: null }
  const due = p.nextDueDate ?? todayISO()
  const next = { ...d, insurance: d.insurance.map((x) => (x.id === id ? { ...x, nextDueDate: addMonths(due, FREQUENCY_MONTHS[x.frequency]) } : x)) }
  const categoryId = d.categories.some((c) => c.id === 'insurance') ? 'insurance' : FALLBACK_CATEGORY_ID
  return withTx(next, makeTx('expense', p.premium, method, `Premium: ${p.name}${p.insurer ? ` (${p.insurer})` : ''}`, categoryId))
}
