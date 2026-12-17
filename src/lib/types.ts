// Core data model for Paisa. Everything the app stores lives in AppData.
// Dates are local calendar dates as "YYYY-MM-DD"; months are "YYYY-MM".

import type { Appearance } from '../appearance/model'

export type ThemeMode = 'light' | 'dark' | 'system'

export interface Settings {
  name: string
  currency: string // ISO code, e.g. "PKR"
  openingBalance: number
  monthlySalary: number
  salaryDay: number // 1–31
  emergencyFundTarget: number
  theme: ThemeMode
  /** Accent, ready-made theme, font size, corners, motion. Synced with the account. */
  appearance: Appearance
  onboarded: boolean
  createdAt: string // ISO timestamp
}

export interface Bucket {
  id: string
  name: string
  percent: number // share of salary, all buckets should total 100
  color: string
}

export type CategoryKind = 'expense' | 'income'

export interface Category {
  id: string
  kind: CategoryKind
  name: string
  emoji: string
  color: string
  bucketId: string // salary bucket for expense categories; empty for income categories
  monthlyLimit: number // expense categories only; per-month overrides live in AppData.monthlyLimits
}

export const TX_TYPES = ['expense', 'income', 'saving', 'investment', 'debt'] as const
export type TxType = (typeof TX_TYPES)[number]

export const PAYMENT_METHODS = ['Cash', 'Bank', 'JazzCash', 'Easypaisa', 'Card'] as const
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]

export interface Transaction {
  id: string
  date: string
  type: TxType
  categoryId: string | null
  amount: number // always positive; the type decides the direction
  method: PaymentMethod
  note: string
  createdAt: string
}

export const FREQUENCIES = ['monthly', 'quarterly', 'half-yearly', 'yearly'] as const
export type Frequency = (typeof FREQUENCIES)[number]

/** Reminder: how many days before the due date to remind (0 = on the day). null/undefined = off. */
export const REMINDER_OFFSETS = [0, 1, 3, 7] as const
export type ReminderOffset = (typeof REMINDER_OFFSETS)[number]

export interface RecurringItem {
  id: string
  name: string
  type: TxType
  categoryId: string | null
  amount: number
  frequency: Frequency
  nextDueDate: string
  method: PaymentMethod
  reminder?: ReminderOffset | null
}

export interface SavingsGoal {
  id: string
  name: string
  target: number
  saved: number
  deadline: string | null
  emoji: string
  builtIn?: 'emergency' // the Emergency Fund goal; its target follows Settings.emergencyFundTarget
}

export const INVESTMENT_TYPES = ['Stocks', 'Mutual Fund', 'ETF', 'Gold', 'Bonds', 'Other'] as const
export type InvestmentType = (typeof INVESTMENT_TYPES)[number]

export interface Investment {
  id: string
  type: InvestmentType
  name: string
  units: number
  buyPrice: number
  fees: number
  currentPrice: number
}

export type LoanDirection = 'given' | 'taken'
export type LoanStatus = 'active' | 'closed'

export interface Loan {
  id: string
  party: string // person or institution
  direction: LoanDirection
  date: string
  principal: number
  repaid: number
  monthlyPayment: number
  nextDueDate: string | null
  status: LoanStatus
  /** The principal moved through cash in this app (lent out of / borrowed into cash). Off = already in the opening balance. */
  cashMoved?: boolean
  reminder?: ReminderOffset | null
}

export interface Installment {
  id: string
  item: string
  totalAmount: number
  downPayment: number
  count: number // number of installments
  paid: number // installments paid so far
  startDate: string // due date of the first installment
  reminder?: ReminderOffset | null
}

export interface Committee {
  id: string
  name: string
  monthlyContribution: number
  members: number // also the number of months
  startDate: string // the committee's first month (payment 1 falls in this month, on dueDay)
  /** Last payment date: start month + (members − 1) months on dueDay by default, editable. */
  endDate: string
  /** Day of the month each payment is due (1–31, clamped to short months). */
  dueDay: number
  myTurnMonth: number // 1-based month index in which I receive the pot
  paidMonths: number
  /** Set when I've received the pot (moves it from Savings into Cash, see netWorth). */
  potReceivedDate?: string | null
  reminder?: ReminderOffset | null
}

export const INSURANCE_TYPES = ['Life', 'Health', 'Car', 'Home', 'Takaful', 'Other'] as const
export type InsuranceType = (typeof INSURANCE_TYPES)[number]
export type InsuranceStatus = 'active' | 'lapsed' | 'matured'

export interface InsurancePolicy {
  id: string
  name: string
  insurer: string
  policyNumber: string
  type: InsuranceType
  coverage: number
  premium: number
  frequency: Frequency
  startDate: string
  /** Next premium or renewal date */
  nextDueDate: string | null
  nominee: string
  status: InsuranceStatus
  notes: string
  reminder?: ReminderOffset | null
}

export interface Asset {
  id: string
  name: string
  value: number
}

export interface AppMeta {
  lastMethod: PaymentMethod
  /** Last finished month already checked for the month-end celebration ("YYYY-MM"). */
  monthEndChecked?: string
}

export interface AppData {
  version: number
  settings: Settings
  buckets: Bucket[]
  categories: Category[]
  /** Per-month category limit overrides: { "2026-12": { [categoryId]: limit } } */
  monthlyLimits: Record<string, Record<string, number>>
  transactions: Transaction[]
  recurring: RecurringItem[]
  goals: SavingsGoal[]
  investments: Investment[]
  loans: Loan[]
  installments: Installment[]
  committees: Committee[]
  insurance: InsurancePolicy[]
  assets: Asset[]
  meta: AppMeta
}
