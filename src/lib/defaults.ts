import { DEFAULT_APPEARANCE } from '../appearance/model'
import type { AppData, Bucket, Category, SavingsGoal, Settings } from './types'

export const DATA_VERSION = 4

export const DEFAULT_BUCKETS: Bucket[] = [
  { id: 'needs', name: 'Needs', percent: 50, color: '#10b981' },
  { id: 'wants', name: 'Wants', percent: 20, color: '#f59e0b' },
  { id: 'savings', name: 'Savings', percent: 15, color: '#3b82f6' },
  { id: 'investment', name: 'Investment', percent: 10, color: '#8b5cf6' },
  { id: 'debt', name: 'Debt', percent: 5, color: '#ef4444' },
]

/** Categories used as the fallback when another category is deleted. They cannot be deleted. */
export const FALLBACK_CATEGORY_ID = 'other'
export const FALLBACK_INCOME_CATEGORY_ID = 'other-income'
/** Added in data v3; existing users get it through the migration. */
export const GYM_CATEGORY_ID = 'gym'
export const isFallbackCategory = (id: string) => id === FALLBACK_CATEGORY_ID || id === FALLBACK_INCOME_CATEGORY_ID

const cat = (id: string, name: string, emoji: string, color: string, bucketId: string): Category => ({
  id,
  kind: 'expense',
  name,
  emoji,
  color,
  bucketId,
  monthlyLimit: 0,
})

const incomeCat = (id: string, name: string, emoji: string, color: string): Category => ({
  id,
  kind: 'income',
  name,
  emoji,
  color,
  bucketId: '',
  monthlyLimit: 0,
})

export const DEFAULT_CATEGORIES: Category[] = [
  cat('household', 'Household', '🏠', '#10b981', 'needs'),
  cat('groceries', 'Groceries', '🛒', '#22c55e', 'needs'),
  cat('utilities', 'Utilities', '💡', '#eab308', 'needs'),
  cat('rent', 'Rent', '🔑', '#0ea5e9', 'needs'),
  cat('transport', 'Transport', '🚌', '#6366f1', 'needs'),
  cat('fuel', 'Fuel', '⛽', '#f97316', 'needs'),
  cat('education', 'Education', '📚', '#3b82f6', 'needs'),
  cat('health', 'Health', '💊', '#ef4444', 'needs'),
  cat('mobile', 'Mobile/Internet', '📱', '#06b6d4', 'needs'),
  cat('eating-out', 'Eating Out', '🍔', '#f43f5e', 'wants'),
  cat('shopping', 'Shopping', '🛍️', '#ec4899', 'wants'),
  cat('entertainment', 'Entertainment', '🎬', '#a855f7', 'wants'),
  cat('family', 'Family/Gifts', '🎁', '#d946ef', 'wants'),
  cat(GYM_CATEGORY_ID, 'Gym / Fitness', '🏋️', '#84cc16', 'wants'),
  cat('insurance', 'Insurance', '🛡️', '#14b8a6', 'needs'),
  cat(FALLBACK_CATEGORY_ID, 'Other', '📦', '#64748b', 'wants'),
]

export const DEFAULT_INCOME_CATEGORIES: Category[] = [
  incomeCat('salary', 'Salary', '💼', '#10b981'),
  incomeCat('freelance', 'Freelance', '💻', '#3b82f6'),
  incomeCat('bonus', 'Bonus', '🎉', '#f59e0b'),
  incomeCat('rental-income', 'Rental Income', '🏘️', '#8b5cf6'),
  incomeCat('gifts-received', 'Gifts Received', '🧧', '#ec4899'),
  incomeCat(FALLBACK_INCOME_CATEGORY_ID, 'Other Income', '💰', '#64748b'),
]

export interface SplitPreset {
  id: '50-30-20' | '60-20-20' | 'custom'
  label: string
  description: string
  percents: Record<string, number>
}

export const SPLIT_PRESETS: SplitPreset[] = [
  {
    id: '50-30-20',
    label: '50 / 30 / 20',
    description: 'Classic: 50% needs, 30% wants, 20% savings',
    percents: { needs: 50, wants: 30, savings: 20, investment: 0, debt: 0 },
  },
  {
    id: '60-20-20',
    label: '60 / 20 / 20',
    description: 'For higher fixed costs: 60% needs, 20% wants, 20% savings',
    percents: { needs: 60, wants: 20, savings: 20, investment: 0, debt: 0 },
  },
  {
    id: 'custom',
    label: 'Custom',
    description: 'Set every bucket yourself',
    percents: Object.fromEntries(DEFAULT_BUCKETS.map((b) => [b.id, b.percent])),
  },
]

export const COLOR_PALETTE = [
  '#10b981', '#22c55e', '#84cc16', '#eab308', '#f59e0b', '#f97316',
  '#ef4444', '#f43f5e', '#ec4899', '#d946ef', '#a855f7', '#8b5cf6',
  '#6366f1', '#3b82f6', '#0ea5e9', '#06b6d4', '#14b8a6', '#64748b',
]

export const EMOJI_CHOICES = [
  '🏠', '🛒', '💡', '🔑', '🚌', '⛽', '📚', '💊', '📱', '🍔', '🛍️', '🎬',
  '🎁', '🛡️', '📦', '☕', '🍕', '🚗', '✈️', '🏥', '👶', '🐶', '💇', '🏋️',
  '🎮', '🎵', '💻', '🧾', '🔧', '🧹', '👕', '💍', '🕌', '🤲', '🎓', '💰',
]

export function defaultSettings(): Settings {
  return {
    name: '',
    currency: 'PKR',
    openingBalance: 0,
    monthlySalary: 0,
    salaryDay: 1,
    emergencyFundTarget: 0,
    theme: 'system',
    appearance: { ...DEFAULT_APPEARANCE },
    onboarded: false,
    createdAt: new Date().toISOString(),
  }
}

export function emergencyGoal(target = 0): SavingsGoal {
  return { id: 'emergency', name: 'Emergency Fund', target, saved: 0, deadline: null, emoji: '🛟', builtIn: 'emergency' }
}

/** A fresh, empty data set (no demo data). */
export function createInitialData(): AppData {
  return {
    version: DATA_VERSION,
    settings: defaultSettings(),
    buckets: DEFAULT_BUCKETS.map((b) => ({ ...b })),
    categories: [...DEFAULT_CATEGORIES, ...DEFAULT_INCOME_CATEGORIES].map((c) => ({ ...c })),
    monthlyLimits: {},
    transactions: [],
    recurring: [],
    goals: [emergencyGoal()],
    investments: [],
    loans: [],
    installments: [],
    committees: [],
    insurance: [],
    assets: [],
    meta: { lastMethod: 'Cash' },
  }
}
