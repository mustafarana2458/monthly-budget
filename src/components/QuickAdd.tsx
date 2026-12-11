import { AnimatePresence, motion } from 'framer-motion'
import { Check, Delete, Trash2 } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { formatMoney, getCurrency } from '../lib/currency'
import { todayISO } from '../lib/dates'
import { METHOD_ICON, TX_META, txTitle } from '../lib/txMeta'
import { PAYMENT_METHODS, TX_TYPES, type PaymentMethod, type Transaction, type TxType } from '../lib/types'
import { useApp } from '../store/AppStore'
import { useToast } from './Toast'
import { Button, Sheet, cx } from './ui'

interface QuickAddApi {
  /** Open the sheet; pass a transaction to edit it. */
  openQuickAdd: (edit?: Transaction) => void
}

const Ctx = createContext<QuickAddApi | null>(null)

export function QuickAddProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<{ key: number; edit?: Transaction } | null>(null)
  const [open, setOpen] = useState(false)
  const keyRef = useRef(0)

  const openQuickAdd = useCallback((edit?: Transaction) => {
    keyRef.current += 1
    setSession({ key: keyRef.current, edit })
    setOpen(true)
  }, [])
  const close = useCallback(() => setOpen(false), [])

  return (
    <Ctx.Provider value={{ openQuickAdd }}>
      {children}
      <Sheet open={open} onClose={close} title={session?.edit ? 'Edit transaction' : 'Quick add'}>
        {session && <QuickAddForm key={session.key} edit={session.edit} onDone={close} />}
      </Sheet>
    </Ctx.Provider>
  )
}

export function useQuickAdd() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useQuickAdd must be used inside <QuickAddProvider>')
  return ctx
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back'] as const
const MAX_INT_DIGITS = 10

function pressKey(prev: string, k: string): string {
  if (k === 'back') return prev.slice(0, -1)
  if (k === '.') return prev.includes('.') ? prev : (prev || '0') + '.'
  const [int, dec] = prev.split('.')
  if (dec !== undefined) return dec.length >= 2 ? prev : prev + k
  if (int.length >= MAX_INT_DIGITS) return prev
  return prev === '0' ? k : prev + k
}

function QuickAddForm({ edit, onDone }: { edit?: Transaction; onDone: () => void }) {
  const { data, addTransaction, updateTransaction, deleteTransaction, restoreTransaction } = useApp()
  const toast = useToast()
  const currency = data.settings.currency
  const cur = getCurrency(currency)

  const [type, setTypeState] = useState<TxType>(edit?.type ?? 'expense')
  const [amountText, setAmountText] = useState(edit ? String(edit.amount) : '')
  const [categoryId, setCategoryId] = useState<string | null>(edit?.categoryId ?? null)
  const [note, setNote] = useState(edit?.note ?? '')
  const [date, setDate] = useState(edit?.date ?? todayISO())
  const [method, setMethod] = useState<PaymentMethod>(edit?.method ?? data.meta.lastMethod)
  const [saved, setSaved] = useState(false)

  const amount = Number(amountText) || 0
  // Expenses and income use categories of their own kind; saving, investment and debt have none.
  const catKind = type === 'expense' || type === 'income' ? type : null
  const needsCategory = catKind !== null
  const kindCategories = data.categories.filter((c) => c.kind === catKind)
  const setType = (t: TxType) => {
    setTypeState(t)
    setCategoryId((id) => (data.categories.find((c) => c.id === id)?.kind === t ? id : null))
  }
  const valid = amount > 0 && (!needsCategory || !!categoryId) && !!date
  const saveLabel = amount <= 0 ? 'Enter an amount' : needsCategory && !categoryId ? 'Pick a category' : `Save ${formatMoney(amount, currency)}`

  const [intPart, decPart] = amountText.split('.')
  const shownAmount = (intPart ? new Intl.NumberFormat(cur.locale).format(Number(intPart)) : '0') + (decPart !== undefined ? `.${decPart}` : '')

  const save = () => {
    if (!valid || saved) return
    const payload = { type, amount, categoryId: needsCategory ? categoryId : null, note: note.trim(), date, method }
    let message: ReactNode
    let undo: (() => void) | undefined
    if (edit) {
      updateTransaction(edit.id, payload)
      message = 'Changes saved'
      undo = () => updateTransaction(edit.id, edit)
    } else {
      const tx = addTransaction(payload)
      const { title } = txTitle(data, tx)
      message = (
        <>
          Added <b>{formatMoney(amount, currency)}</b> · {title}
        </>
      )
      undo = () => deleteTransaction(tx.id)
    }
    setSaved(true)
    try {
      navigator.vibrate?.(15)
    } catch {
      /* not supported */
    }
    window.setTimeout(() => {
      onDone()
      toast({ message, action: { label: 'Undo', onClick: undo } })
    }, 650)
  }

  const remove = () => {
    if (!edit) return
    deleteTransaction(edit.id)
    onDone()
    toast({ message: 'Transaction deleted', action: { label: 'Undo', onClick: () => restoreTransaction(edit) } })
  }

  // Physical keyboard: digits, dot, backspace and Enter work while focus is not in a text field.
  const saveRef = useRef(save)
  saveRef.current = save
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      const inField = el && ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)
      if (e.key === 'Enter' && !(el instanceof HTMLButtonElement)) {
        e.preventDefault()
        saveRef.current()
        return
      }
      if (inField || e.ctrlKey || e.metaKey || e.altKey) return
      if (/^[0-9]$/.test(e.key) || e.key === '.' || e.key === ',') {
        e.preventDefault()
        setAmountText((p) => pressKey(p, e.key === ',' ? '.' : e.key))
      } else if (e.key === 'Backspace') {
        e.preventDefault()
        setAmountText((p) => pressKey(p, 'back'))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="relative">
      {/* Type switcher */}
      <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {TX_TYPES.map((t) => {
          const m = TX_META[t]
          const active = type === t
          return (
            <button
              key={t}
              type="button"
              onClick={() => setType(t)}
              className={cx(
                'shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold transition',
                active ? 'text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700',
              )}
              style={active ? { background: m.color } : undefined}
            >
              {m.short}
            </button>
          )
        })}
      </div>

      {/* Amount */}
      <div className="py-3 text-center" aria-live="polite">
        <div className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{TX_META[type].label}</div>
        <div className={cx('mt-1 flex items-baseline justify-center gap-1.5 font-bold tabular-nums', amountText ? 'text-slate-900 dark:text-white' : 'text-slate-300 dark:text-slate-600')}>
          <span className="text-2xl text-slate-400">{cur.symbol}</span>
          <motion.span key={amountText.length} initial={{ scale: 1.06 }} animate={{ scale: 1 }} className="text-5xl">
            {shownAmount}
          </motion.span>
        </div>
      </div>

      {/* Categories (expense and income) */}
      {needsCategory && (
        <div className="grid max-h-48 grid-cols-5 gap-1.5 overflow-y-auto pb-1" role="radiogroup" aria-label="Category">
          {kindCategories.map((c) => {
            const active = categoryId === c.id
            return (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setCategoryId(c.id)}
                className={cx(
                  'flex flex-col items-center gap-0.5 rounded-2xl px-1 py-1.5 transition active:scale-95',
                  active ? 'ring-2' : 'hover:bg-slate-100 dark:hover:bg-slate-800',
                )}
                style={active ? { background: `${c.color}22`, boxShadow: `inset 0 0 0 2px ${c.color}` } : undefined}
              >
                <span className="text-2xl leading-none">{c.emoji}</span>
                <span className="w-full truncate text-center text-[10px] font-medium text-slate-600 dark:text-slate-300">{c.name}</span>
              </button>
            )
          })}
        </div>
      )}

      {/* Note + date */}
      <div className="mt-2 flex gap-2">
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Add a note (optional)"
          maxLength={80}
          aria-label="Note"
          className="min-w-0 flex-1 rounded-xl bg-slate-100 px-3 py-2 text-sm outline-none ring-2 ring-transparent focus:ring-emerald-500 dark:bg-slate-800"
        />
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          aria-label="Date"
          className="w-[8.5rem] rounded-xl bg-slate-100 px-2 py-2 text-sm outline-none ring-2 ring-transparent focus:ring-emerald-500 dark:bg-slate-800"
        />
      </div>

      {/* Payment method */}
      <div className="no-scrollbar -mx-1 mt-2 flex gap-1.5 overflow-x-auto px-1 pb-1" role="radiogroup" aria-label="Payment method">
        {PAYMENT_METHODS.map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={method === m}
            onClick={() => setMethod(m)}
            className={cx(
              'shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition',
              method === m
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700',
            )}
          >
            {METHOD_ICON[m]} {m}
          </button>
        ))}
      </div>

      {/* Keypad */}
      <div className="mt-3 grid grid-cols-3 gap-1.5">
        {KEYS.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setAmountText((p) => pressKey(p, k))}
            className="flex h-12 items-center justify-center rounded-2xl bg-slate-100 text-xl font-semibold text-slate-900 transition hover:bg-slate-200 active:scale-95 active:bg-slate-300 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700"
            aria-label={k === 'back' ? 'Delete digit' : k}
          >
            {k === 'back' ? <Delete size={22} /> : k}
          </button>
        ))}
      </div>

      <div className="mt-3 flex gap-2">
        {edit && (
          <Button variant="secondary" onClick={remove} aria-label="Delete transaction" className="text-rose-600 dark:text-rose-400">
            <Trash2 size={18} />
          </Button>
        )}
        <Button className="flex-1 py-3.5 text-base" disabled={!valid} onClick={save}>
          {saveLabel}
        </Button>
      </div>

      {/* Success animation */}
      <AnimatePresence>
        {saved && (
          <motion.div
            className="absolute inset-0 z-10 flex flex-col items-center justify-center rounded-2xl bg-white/90 backdrop-blur-sm dark:bg-slate-900/90"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
          >
            <motion.div
              initial={{ scale: 0, rotate: -45 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', bounce: 0.5, duration: 0.5 }}
              className="flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg shadow-emerald-500/30"
            >
              <Check size={40} strokeWidth={3} />
            </motion.div>
            <motion.p initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.15 }} className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
              {edit ? 'Updated!' : 'Saved!'}
            </motion.p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
