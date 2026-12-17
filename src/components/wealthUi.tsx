// Small building blocks shared by the Goals & Wealth tabs.

import { motion } from 'framer-motion'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useCallback, type ReactNode } from 'react'
import { METHOD_ICON } from '../lib/txMeta'
import { PAYMENT_METHODS, type AppData, type PaymentMethod } from '../lib/types'
import type { CollectionKey } from '../lib/wealth'
import { useApp } from '../store/AppStore'
import { useToast } from './Toast'
import { Button, Card, cx, inputClass } from './ui'

export function NumberInput({ value, onChange, min = 0, max, ...rest }: { value: number; onChange: (n: number) => void; min?: number; max?: number; 'aria-label'?: string }) {
  return (
    <input
      {...rest}
      type="number"
      inputMode="decimal"
      min={min}
      max={max}
      step="any"
      value={Number.isFinite(value) && value !== 0 ? value : value === 0 ? '0' : ''}
      onChange={(e) => onChange(e.target.value === '' ? 0 : Number(e.target.value))}
      className={cx(inputClass, 'tabular-nums')}
    />
  )
}

export function DateInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <input type="date" value={value} onChange={(e) => onChange(e.target.value)} className={inputClass} />
}

export function SelectInput<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as T)} className={inputClass}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  )
}

export function MethodPicker({ value, onChange }: { value: PaymentMethod; onChange: (m: PaymentMethod) => void }) {
  return (
    <div className="no-scrollbar flex gap-1.5 overflow-x-auto" role="radiogroup" aria-label="Payment method">
      {PAYMENT_METHODS.map((m) => (
        <button
          key={m}
          type="button"
          role="radio"
          aria-checked={value === m}
          onClick={() => onChange(m)}
          className={cx(
            'shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition',
            value === m ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300',
          )}
        >
          {METHOD_ICON[m]} {m}
        </button>
      ))}
    </div>
  )
}

export function CheckRow({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-slate-50 p-3 dark:bg-slate-800/60">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-accent-600" />
      <span>
        <span className="block text-sm font-medium text-slate-800 dark:text-slate-100">{label}</span>
        {hint && <span className="block text-xs text-slate-500 dark:text-slate-400">{hint}</span>}
      </span>
    </label>
  )
}

export function FormActions({ onCancel, submitLabel, disabled }: { onCancel: () => void; submitLabel: string; disabled?: boolean }) {
  return (
    <div className="flex gap-3 pt-2">
      <Button variant="secondary" className="flex-1" onClick={onCancel}>
        Cancel
      </Button>
      <Button type="submit" className="flex-1" disabled={disabled}>
        {submitLabel}
      </Button>
    </div>
  )
}

export function ProgressBar({ pct, color = 'var(--color-accent-500)', className }: { pct: number; color?: string; className?: string }) {
  return (
    <div className={cx('h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800', className)}>
      <motion.div
        className="h-full rounded-full"
        style={{ background: color }}
        initial={{ width: 0 }}
        animate={{ width: `${Math.min(Math.max(pct, 0), 1) * 100}%` }}
        transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
      />
    </div>
  )
}

/** Label/value pair used inside item cards. */
export function KV({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{label}</p>
      <p className="font-semibold tabular-nums text-slate-900 dark:text-white">{children}</p>
    </div>
  )
}

export function ItemActions({ onEdit, onDelete, name }: { onEdit: () => void; onDelete?: () => void; name: string }) {
  return (
    <div className="flex shrink-0 items-center">
      <button onClick={onEdit} className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200" aria-label={`Edit ${name}`}>
        <Pencil size={16} />
      </button>
      {onDelete && (
        <button onClick={onDelete} className="rounded-full p-2 text-slate-400 hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-500/15" aria-label={`Delete ${name}`}>
          <Trash2 size={16} />
        </button>
      )}
    </div>
  )
}

export function TabHeader({ title, subtitle, addLabel, onAdd }: { title: string; subtitle: string; addLabel: string; onAdd: () => void }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">{title}</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>
      </div>
      <Button onClick={onAdd}>
        <Plus size={16} /> {addLabel}
      </Button>
    </div>
  )
}

export function EmptyState({ emoji, title, text, actionLabel, onAction }: { emoji: string; title: string; text: string; actionLabel: string; onAction: () => void }) {
  return (
    <Card className="flex flex-col items-center py-12 text-center">
      <span className="text-5xl">{emoji}</span>
      <p className="mt-4 font-semibold text-slate-900 dark:text-white">{title}</p>
      <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">{text}</p>
      <Button className="mt-5" onClick={onAction}>
        <Plus size={16} /> {actionLabel}
      </Button>
    </Card>
  )
}

/** Delete an item from a collection with an Undo toast that puts the collection back as it was. */
export function useDeleteWithUndo(key: CollectionKey) {
  const { data, removeItem, update } = useApp()
  const toast = useToast()
  return useCallback(
    (id: string, label: string) => {
      const before = data[key]
      removeItem(key, id)
      toast({ message: <>Deleted {label}</>, action: { label: 'Undo', onClick: () => update((d) => ({ ...d, [key]: before }) as AppData) } })
    },
    [data, key, removeItem, toast, update],
  )
}

/**
 * Run a compound action (e.g. "Mark paid") with an Undo that restores the touched collection and
 * removes the transaction it created.
 */
export function useActionWithUndo() {
  const { data, update } = useApp()
  const toast = useToast()
  return useCallback(
    (key: CollectionKey, run: (d: AppData) => { data: AppData; txId: string | null }, message: ReactNode, after?: (next: AppData) => void) => {
      // Computed once from the current state (not inside the updater, which React may run twice).
      const before = data[key]
      const res = run(data)
      const txId = res.txId
      update(() => res.data)
      after?.(res.data)
      toast({
        message,
        action: {
          label: 'Undo',
          onClick: () => update((d) => ({ ...d, [key]: before, transactions: d.transactions.filter((t) => t.id !== txId) }) as AppData),
        },
      })
    },
    [data, toast, update],
  )
}
