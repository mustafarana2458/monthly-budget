import { motion } from 'framer-motion'
import { CalendarRange, ChevronLeft, ChevronRight, Pencil, Plus, ReceiptText, Search, SearchX, Trash2, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AnimatedMoney } from '../components/AnimatedMoney'
import { useQuickAdd } from '../components/QuickAdd'
import { useToast } from '../components/Toast'
import { Button, Card, cx } from '../components/ui'
import { formatMoney } from '../lib/currency'
import { addMonths, monthKey, monthLabel, parseISODate, toISODate, todayISO } from '../lib/dates'
import { METHOD_ICON, TX_META, categoryOf, signedAmount, txTitle } from '../lib/txMeta'
import { PAYMENT_METHODS, TX_TYPES, type Transaction } from '../lib/types'
import { useApp } from '../store/AppStore'

const isTouch = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches

function dayLabel(date: string): string {
  const today = todayISO()
  if (date === today) return 'Today'
  const y = new Date()
  y.setDate(y.getDate() - 1)
  if (date === toISODate(y)) return 'Yesterday'
  const d = parseISODate(date)
  const sameYear = d.getFullYear() === new Date().getFullYear()
  return d.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) })
}

const selectClass =
  'rounded-full border-0 bg-white py-2 pl-3 pr-8 text-sm font-medium text-slate-700 shadow-sm ring-1 ring-slate-900/5 outline-none focus:ring-2 focus:ring-emerald-500 dark:bg-slate-900 dark:text-slate-200 dark:ring-white/10'

export function TransactionsScreen() {
  const { data, deleteTransaction, restoreTransaction } = useApp()
  const { openQuickAdd } = useQuickAdd()
  const toast = useToast()
  const currency = data.settings.currency
  const [params, setParams] = useSearchParams()

  const month = params.get('month') ?? monthKey(new Date())
  const q = params.get('q') ?? ''
  const type = params.get('type') ?? ''
  const cat = params.get('cat') ?? ''
  const method = params.get('method') ?? ''
  const hasFilters = !!(q || type || cat || method)

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }
  const clearFilters = () => {
    const next = new URLSearchParams()
    if (params.get('month')) next.set('month', month)
    setParams(next, { replace: true })
  }
  const shiftMonth = (delta: number) => setParam('month', monthKey(addMonths(`${month === 'all' ? monthKey(new Date()) : month}-01`, delta)))

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return data.transactions
      .filter((t) => {
        if (month !== 'all' && monthKey(t.date) !== month) return false
        if (type && t.type !== type) return false
        if (cat && t.categoryId !== cat) return false
        if (method && t.method !== method) return false
        if (needle) {
          const hay = [t.note, categoryOf(data, t)?.name ?? '', TX_META[t.type].label, t.method, String(t.amount)].join(' ').toLowerCase()
          if (!hay.includes(needle)) return false
        }
        return true
      })
      .sort((a, b) => (a.date === b.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date)))
  }, [data, month, q, type, cat, method])

  const groups = useMemo(() => {
    const map = new Map<string, Transaction[]>()
    for (const t of filtered) map.set(t.date, [...(map.get(t.date) ?? []), t])
    return [...map.entries()]
  }, [filtered])

  const moneyIn = filtered.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0)
  const moneyOut = filtered.filter((t) => t.type !== 'income').reduce((s, t) => s + t.amount, 0)

  const remove = (t: Transaction) => {
    deleteTransaction(t.id)
    toast({ message: <>Deleted <b>{formatMoney(t.amount, currency)}</b> · {txTitle(data, t).title}</>, action: { label: 'Undo', onClick: () => restoreTransaction(t) } })
  }

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Transactions</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {filtered.length} {filtered.length === 1 ? 'entry' : 'entries'}
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-full bg-white p-1 shadow-sm ring-1 ring-slate-900/5 dark:bg-slate-900 dark:ring-white/10">
          <button onClick={() => shiftMonth(-1)} className="rounded-full p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Previous month">
            <ChevronLeft size={18} />
          </button>
          <span className="min-w-32 text-center text-sm font-semibold">{month === 'all' ? 'All time' : monthLabel(month)}</span>
          <button onClick={() => shiftMonth(1)} className="rounded-full p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Next month">
            <ChevronRight size={18} />
          </button>
          <button
            onClick={() => setParam('month', month === 'all' ? '' : 'all')}
            className={cx('flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-semibold', month === 'all' ? 'bg-emerald-600 text-white' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800')}
            aria-pressed={month === 'all'}
          >
            <CalendarRange size={14} /> All
          </button>
        </div>
      </header>

      {/* Search + filters */}
      <div className="space-y-2">
        <div className="relative">
          <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={q}
            onChange={(e) => setParam('q', e.target.value)}
            placeholder="Search notes, categories, amounts…"
            className="w-full rounded-2xl border-0 bg-white py-3 pl-11 pr-10 text-sm shadow-sm ring-1 ring-slate-900/5 outline-none focus:ring-2 focus:ring-emerald-500 dark:bg-slate-900 dark:ring-white/10"
          />
          {q && (
            <button onClick={() => setParam('q', '')} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Clear search">
              <X size={16} />
            </button>
          )}
        </div>
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
          <select className={selectClass} value={type} onChange={(e) => setParam('type', e.target.value)} aria-label="Filter by type">
            <option value="">All types</option>
            {TX_TYPES.map((t) => (
              <option key={t} value={t}>
                {TX_META[t].label}
              </option>
            ))}
          </select>
          <select className={selectClass} value={cat} onChange={(e) => setParam('cat', e.target.value)} aria-label="Filter by category">
            <option value="">All categories</option>
            {(['expense', 'income'] as const).map((k) => (
              <optgroup key={k} label={k === 'expense' ? 'Expense categories' : 'Income categories'}>
                {data.categories
                  .filter((c) => c.kind === k)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.emoji} {c.name}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
          <select className={selectClass} value={method} onChange={(e) => setParam('method', e.target.value)} aria-label="Filter by payment method">
            <option value="">All methods</option>
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          {hasFilters && (
            <button onClick={clearFilters} className="shrink-0 rounded-full px-3 py-2 text-sm font-semibold text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-500/10">
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Totals */}
      {filtered.length > 0 && (
        <div className="grid grid-cols-2 gap-3">
          <Card className="p-4">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Money in</p>
            <AnimatedMoney value={moneyIn} className="text-xl font-bold text-emerald-600 dark:text-emerald-400" />
          </Card>
          <Card className="p-4">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Money out</p>
            <AnimatedMoney value={moneyOut} className="text-xl font-bold text-slate-900 dark:text-white" />
          </Card>
        </div>
      )}

      {/* List */}
      {groups.length === 0 ? (
        <Card className="flex flex-col items-center py-14 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-3xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">
            {data.transactions.length === 0 ? <ReceiptText size={30} /> : <SearchX size={30} />}
          </span>
          {data.transactions.length === 0 ? (
            <>
              <p className="mt-4 font-semibold text-slate-900 dark:text-white">No expenses yet</p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Tap + to add your first one. It takes about 5 seconds.</p>
              <Button className="mt-5" onClick={() => openQuickAdd()}>
                <Plus size={18} /> Add transaction
              </Button>
            </>
          ) : (
            <>
              <p className="mt-4 font-semibold text-slate-900 dark:text-white">Nothing here</p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {hasFilters ? 'No transactions match these filters.' : `No transactions in ${month === 'all' ? 'this period' : monthLabel(month)}.`}
              </p>
              {hasFilters && (
                <Button variant="secondary" className="mt-5" onClick={clearFilters}>
                  Clear filters
                </Button>
              )}
            </>
          )}
        </Card>
      ) : (
        <div className="space-y-4">
          {groups.map(([date, txs]) => {
            const net = txs.reduce((s, t) => s + signedAmount(t), 0)
            return (
              <section key={date}>
                <div className="mb-2 flex items-baseline justify-between px-1">
                  <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-300">{dayLabel(date)}</h2>
                  <span className={cx('text-sm font-semibold tabular-nums', net > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400')}>
                    {formatMoney(net, currency, { signed: true })}
                  </span>
                </div>
                <ul className="divide-y divide-slate-100 overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-slate-900/5 dark:divide-slate-800 dark:bg-slate-900 dark:ring-white/10">
                  {txs.map((t) => (
                    <TxRow key={t.id} tx={t} onEdit={() => openQuickAdd(t)} onDelete={() => remove(t)} />
                  ))}
                </ul>
              </section>
            )
          })}
          {isTouch && <p className="text-center text-xs text-slate-400">Tip: swipe a row left to edit or delete.</p>}
        </div>
      )}
    </div>
  )
}

const ACTIONS_WIDTH = 144

function TxRow({ tx, onEdit, onDelete }: { tx: Transaction; onEdit: () => void; onDelete: () => void }) {
  const { data } = useApp()
  const [open, setOpen] = useState(false)
  const { title, emoji } = txTitle(data, tx)
  const c = categoryOf(data, tx)
  const meta = TX_META[tx.type]
  const sub = [tx.note, tx.type === 'income' && c ? meta.label : null].filter(Boolean).join(' · ')

  return (
    <li className="group relative overflow-hidden">
      {isTouch && (
        <div className="absolute inset-y-0 right-0 flex" style={{ width: ACTIONS_WIDTH }}>
          <button onClick={() => { setOpen(false); onEdit() }} className="flex flex-1 flex-col items-center justify-center gap-1 bg-slate-500 text-xs font-semibold text-white">
            <Pencil size={18} /> Edit
          </button>
          <button onClick={() => { setOpen(false); onDelete() }} className="flex flex-1 flex-col items-center justify-center gap-1 bg-rose-600 text-xs font-semibold text-white">
            <Trash2 size={18} /> Delete
          </button>
        </div>
      )}
      <motion.div
        drag={isTouch ? 'x' : false}
        dragDirectionLock
        dragConstraints={{ left: -ACTIONS_WIDTH, right: 0 }}
        dragElastic={0.08}
        animate={{ x: open ? -ACTIONS_WIDTH : 0 }}
        transition={{ type: 'spring', bounce: 0, duration: 0.3 }}
        onDragEnd={(_, info) => setOpen(info.offset.x < -50 || info.velocity.x < -300 || (open && info.offset.x < 40))}
        onTap={() => (open ? setOpen(false) : onEdit())}
        tabIndex={0}
        aria-label={`${title}, ${formatMoney(tx.amount, data.settings.currency)}. Open to edit`}
        className="relative flex cursor-pointer items-center gap-3 bg-white px-4 py-3 transition-colors hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800/60"
      >
        <span
          className={cx('flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-xl', !c && meta.soft)}
          style={c ? { background: `${c.color}22` } : undefined}
        >
          {emoji}
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold text-slate-900 dark:text-white">{title}</div>
          <div className="truncate text-xs text-slate-500 dark:text-slate-400">
            {sub && <>{sub} · </>}
            {METHOD_ICON[tx.method]} {tx.method}
          </div>
        </div>
        <div className={cx('shrink-0 text-right font-bold tabular-nums', meta.text)}>{formatMoney(tx.type === 'income' ? tx.amount : -tx.amount, data.settings.currency, { signed: true })}</div>
        {!isTouch && (
          <div className="absolute inset-y-0 right-3 hidden items-center gap-1 bg-gradient-to-l from-slate-50 from-70% pl-8 group-focus-within:flex group-hover:flex dark:from-slate-800">
            <button
              onClick={(e) => { e.stopPropagation(); onEdit() }}
              onPointerDown={(e) => e.stopPropagation()}
              className="rounded-full p-2 text-slate-500 hover:bg-slate-200 hover:text-slate-900 dark:hover:bg-slate-700 dark:hover:text-white"
              aria-label="Edit transaction"
            >
              <Pencil size={16} />
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); onDelete() }}
              onPointerDown={(e) => e.stopPropagation()}
              className="rounded-full p-2 text-slate-500 hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-500/15"
              aria-label="Delete transaction"
            >
              <Trash2 size={16} />
            </button>
          </div>
        )}
      </motion.div>
    </li>
  )
}
