import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { FALLBACK_CATEGORY_ID, FALLBACK_INCOME_CATEGORY_ID, createInitialData, isFallbackCategory } from '../lib/defaults'
import { uid } from '../lib/id'
import type { CollectionKey } from '../lib/wealth'
import { clearData, loadData, saveData, type LoadResult } from '../lib/storage'
import type { AppData, Bucket, Category, Settings, Transaction } from '../lib/types'

export type TransactionInput = Omit<Transaction, 'id' | 'createdAt'>

export interface OnboardingInput {
  name: string
  currency: string
  monthlySalary: number
  openingBalance: number
  buckets: Bucket[]
}

interface AppStore {
  data: AppData
  /** Problem found while loading (corrupt or unavailable storage), shown once as a banner. */
  loadIssue: LoadResult['status'] | null
  saveFailed: boolean
  update: (recipe: (d: AppData) => AppData) => void
  updateSettings: (patch: Partial<Settings>) => void
  setBuckets: (buckets: Bucket[]) => void
  completeOnboarding: (input: OnboardingInput) => void
  addCategory: (c: Omit<Category, 'id'>) => void
  updateCategory: (id: string, patch: Partial<Omit<Category, 'id'>>) => void
  deleteCategory: (id: string) => void
  addTransaction: (t: TransactionInput) => Transaction
  updateTransaction: (id: string, patch: Partial<TransactionInput>) => void
  deleteTransaction: (id: string) => void
  /** Put a deleted transaction back (used by Undo). */
  restoreTransaction: (t: Transaction) => void
  /** Set one category's limit for one month ("YYYY-MM"). */
  setMonthLimit: (month: string, categoryId: string, limit: number) => void
  /** Replace a month's limits with a full map of category id -> limit. */
  setMonthLimits: (month: string, limits: Record<string, number>) => void
  /** Insert or replace (by id) an item in a Goals & Wealth collection. */
  saveItem: <K extends CollectionKey>(key: K, item: AppData[K][number]) => void
  removeItem: (key: CollectionKey, id: string) => void
  resetAll: () => void
  /** Replace everything (restore from backup, load demo data). */
  replaceData: (data: AppData) => void
  dismissLoadIssue: () => void
}

const Ctx = createContext<AppStore | null>(null)

function initialState(): { data: AppData; issue: LoadResult['status'] | null } {
  const res = loadData()
  if (res.status === 'ok') return { data: res.data, issue: null }
  return { data: createInitialData(), issue: res.status === 'empty' ? null : res.status }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const init = useRef<ReturnType<typeof initialState>>(null)
  if (!init.current) init.current = initialState()

  const [data, setData] = useState<AppData>(init.current.data)
  const [loadIssue, setLoadIssue] = useState(init.current.issue)
  const [saveFailed, setSaveFailed] = useState(false)

  useEffect(() => {
    setSaveFailed(!saveData(data))
  }, [data])

  const update = useCallback((recipe: (d: AppData) => AppData) => setData((d) => recipe(d)), [])

  const updateSettings = useCallback(
    (patch: Partial<Settings>) =>
      update((d) => {
        const settings = { ...d.settings, ...patch }
        // The built-in Emergency Fund goal always follows the settings target.
        const goals =
          patch.emergencyFundTarget !== undefined
            ? d.goals.map((g) => (g.builtIn === 'emergency' ? { ...g, target: settings.emergencyFundTarget } : g))
            : d.goals
        return { ...d, settings, goals }
      }),
    [update],
  )

  const setBuckets = useCallback((buckets: Bucket[]) => update((d) => ({ ...d, buckets })), [update])

  const completeOnboarding = useCallback(
    (input: OnboardingInput) =>
      update((d) => ({
        ...d,
        buckets: input.buckets,
        settings: {
          ...d.settings,
          name: input.name.trim(),
          currency: input.currency,
          monthlySalary: input.monthlySalary,
          openingBalance: input.openingBalance,
          onboarded: true,
        },
      })),
    [update],
  )

  const addCategory = useCallback(
    (c: Omit<Category, 'id'>) => update((d) => ({ ...d, categories: [...d.categories, { ...c, id: uid() }] })),
    [update],
  )

  const updateCategory = useCallback(
    (id: string, patch: Partial<Omit<Category, 'id'>>) =>
      update((d) => ({ ...d, categories: d.categories.map((c) => (c.id === id ? { ...c, ...patch } : c)) })),
    [update],
  )

  const deleteCategory = useCallback(
    (id: string) =>
      update((d) => {
        if (isFallbackCategory(id)) return d
        const kind = d.categories.find((c) => c.id === id)?.kind
        const fallback = kind === 'income' ? FALLBACK_INCOME_CATEGORY_ID : FALLBACK_CATEGORY_ID
        const reassign = <T extends { categoryId: string | null }>(x: T): T =>
          x.categoryId === id ? { ...x, categoryId: fallback } : x
        const monthlyLimits = Object.fromEntries(
          Object.entries(d.monthlyLimits).map(([m, limits]) => {
            const { [id]: _removed, ...rest } = limits
            void _removed
            return [m, rest]
          }),
        )
        return {
          ...d,
          categories: d.categories.filter((c) => c.id !== id),
          transactions: d.transactions.map(reassign),
          recurring: d.recurring.map(reassign),
          monthlyLimits,
        }
      }),
    [update],
  )

  const addTransaction = useCallback(
    (t: TransactionInput) => {
      const tx: Transaction = { ...t, id: uid(), createdAt: new Date().toISOString() }
      update((d) => ({ ...d, transactions: [...d.transactions, tx], meta: { ...d.meta, lastMethod: t.method } }))
      return tx
    },
    [update],
  )

  const updateTransaction = useCallback(
    (id: string, patch: Partial<TransactionInput>) =>
      update((d) => ({
        ...d,
        transactions: d.transactions.map((t) => (t.id === id ? { ...t, ...patch } : t)),
        meta: patch.method ? { ...d.meta, lastMethod: patch.method } : d.meta,
      })),
    [update],
  )

  const deleteTransaction = useCallback(
    (id: string) => update((d) => ({ ...d, transactions: d.transactions.filter((t) => t.id !== id) })),
    [update],
  )

  const restoreTransaction = useCallback(
    (t: Transaction) =>
      update((d) => (d.transactions.some((x) => x.id === t.id) ? d : { ...d, transactions: [...d.transactions, t] })),
    [update],
  )

  const setMonthLimit = useCallback(
    (month: string, categoryId: string, limit: number) =>
      update((d) => ({ ...d, monthlyLimits: { ...d.monthlyLimits, [month]: { ...d.monthlyLimits[month], [categoryId]: limit } } })),
    [update],
  )

  const setMonthLimits = useCallback(
    (month: string, limits: Record<string, number>) => update((d) => ({ ...d, monthlyLimits: { ...d.monthlyLimits, [month]: { ...limits } } })),
    [update],
  )

  const saveItem = useCallback(
    <K extends CollectionKey>(key: K, item: AppData[K][number]) =>
      update((d) => {
        const list = d[key] as AppData[K][number][]
        const exists = list.some((x) => x.id === item.id)
        return { ...d, [key]: exists ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item] } as AppData
      }),
    [update],
  )

  const removeItem = useCallback(
    (key: CollectionKey, id: string) => update((d) => ({ ...d, [key]: (d[key] as { id: string }[]).filter((x) => x.id !== id) }) as AppData),
    [update],
  )

  const resetAll = useCallback(() => {
    // Stay signed in and keep the sync state, so the reset also reaches the account.
    clearData(['paisa:auth', 'paisa:sync', 'paisa:appearance'])
    setData(createInitialData())
  }, [])

  const replaceData = useCallback((next: AppData) => setData(next), [])

  const value = useMemo<AppStore>(
    () => ({
      data,
      loadIssue,
      saveFailed,
      update,
      updateSettings,
      setBuckets,
      completeOnboarding,
      addCategory,
      updateCategory,
      deleteCategory,
      addTransaction,
      updateTransaction,
      deleteTransaction,
      restoreTransaction,
      setMonthLimit,
      setMonthLimits,
      saveItem,
      removeItem,
      resetAll,
      replaceData,
      dismissLoadIssue: () => setLoadIssue(null),
    }),
    [data, loadIssue, saveFailed, update, updateSettings, setBuckets, completeOnboarding, addCategory, updateCategory, deleteCategory, addTransaction, updateTransaction, deleteTransaction, restoreTransaction, setMonthLimit, setMonthLimits, saveItem, removeItem, resetAll, replaceData],
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useApp(): AppStore {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useApp must be used inside <AppProvider>')
  return ctx
}

/** The user's currency code. */
export function useCurrency() {
  return useApp().data.settings.currency
}
