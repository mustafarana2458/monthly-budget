import { ArrowDownLeft, Landmark, PiggyBank, ShoppingBag, TrendingUp, type LucideIcon } from 'lucide-react'
import type { AppData, Category, PaymentMethod, Transaction, TxType } from './types'

export interface TxTypeMeta {
  label: string
  short: string
  icon: LucideIcon
  /** Text color for amounts */
  text: string
  /** Soft background for the icon badge */
  soft: string
  /** Solid color (charts, chips) */
  color: string
  emoji: string
}

export const TX_META: Record<TxType, TxTypeMeta> = {
  expense: { label: 'Expense', short: 'Expense', icon: ShoppingBag, text: 'text-slate-900 dark:text-white', soft: 'bg-rose-100 dark:bg-rose-500/15', color: '#f43f5e', emoji: '💸' },
  income: { label: 'Income', short: 'Income', icon: ArrowDownLeft, text: 'text-emerald-600 dark:text-emerald-400', soft: 'bg-emerald-100 dark:bg-emerald-500/15', color: '#10b981', emoji: '💰' },
  saving: { label: 'Saving', short: 'Saving', icon: PiggyBank, text: 'text-sky-600 dark:text-sky-400', soft: 'bg-sky-100 dark:bg-sky-500/15', color: '#0ea5e9', emoji: '🐷' },
  investment: { label: 'Investment', short: 'Invest', icon: TrendingUp, text: 'text-violet-600 dark:text-violet-400', soft: 'bg-violet-100 dark:bg-violet-500/15', color: '#8b5cf6', emoji: '📈' },
  debt: { label: 'Debt Payment', short: 'Debt', icon: Landmark, text: 'text-amber-600 dark:text-amber-400', soft: 'bg-amber-100 dark:bg-amber-500/15', color: '#f59e0b', emoji: '🏦' },
}

export const METHOD_ICON: Record<PaymentMethod, string> = {
  Cash: '💵',
  Bank: '🏦',
  JazzCash: '📲',
  Easypaisa: '📲',
  Card: '💳',
}

/** Money in is positive, everything else (spend, save, invest, repay) moves cash out. */
export const signedAmount = (t: Transaction) => (t.type === 'income' ? t.amount : -t.amount)

export function categoryOf(data: AppData, t: Pick<Transaction, 'categoryId'>): Category | undefined {
  return t.categoryId ? data.categories.find((c) => c.id === t.categoryId) : undefined
}

/** Title shown for a transaction row: category name for expenses, otherwise the type. */
export function txTitle(data: AppData, t: Transaction): { title: string; emoji: string } {
  const c = categoryOf(data, t)
  if (c) return { title: c.name, emoji: c.emoji }
  return { title: TX_META[t.type].label, emoji: TX_META[t.type].emoji }
}
