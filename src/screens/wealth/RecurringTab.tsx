import { CheckCircle2 } from 'lucide-react'
import { useState } from 'react'
import { Button, Card, Field, Input, MoneyInput, Sheet, cx } from '../../components/ui'
import { DateInput, EmptyState, FormActions, ItemActions, MethodPicker, SelectInput, TabHeader, useActionWithUndo, useDeleteWithUndo } from '../../components/wealthUi'
import { formatMoney } from '../../lib/currency'
import { parseISODate, todayISO } from '../../lib/dates'
import { uid } from '../../lib/id'
import { daysBetween, dueLabel } from '../../lib/month'
import { TX_META } from '../../lib/txMeta'
import { FREQUENCIES, TX_TYPES, type Frequency, type PaymentMethod, type RecurringItem, type ReminderOffset, type TxType } from '../../lib/types'
import { ReminderPicker } from '../../reminders/ui'
import { FREQUENCY_LABEL, markRecurringPaid } from '../../lib/wealth'
import { useApp } from '../../store/AppStore'

export function RecurringTab() {
  const { data } = useApp()
  const act = useActionWithUndo()
  const currency = data.settings.currency
  const [editing, setEditing] = useState<RecurringItem | 'new' | null>(null)
  const del = useDeleteWithUndo('recurring')
  const items = [...data.recurring].sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate))
  const monthlyOut = data.recurring
    .filter((r) => r.type !== 'income')
    .reduce((s, r) => s + r.amount / { monthly: 1, quarterly: 3, 'half-yearly': 6, yearly: 12 }[r.frequency], 0)

  return (
    <div className="space-y-4">
      <TabHeader title="Recurring" subtitle="Bills and payments that repeat. Mark them paid in one tap." addLabel="Add recurring" onAdd={() => setEditing('new')} />
      {items.length > 0 && (
        <Card className="p-4">
          <p className="text-sm text-slate-500 dark:text-slate-400">Recurring outgoings, averaged per month</p>
          <p className="text-2xl font-bold text-slate-900 dark:text-white">{formatMoney(Math.round(monthlyOut), currency)}</p>
        </Card>
      )}

      {items.length === 0 ? (
        <EmptyState emoji="🔁" title="No recurring items" text="Add bills like electricity, internet, school fees or insurance. They'll show on your dashboard before they're due." actionLabel="Add recurring" onAction={() => setEditing('new')} />
      ) : (
        <Card className="p-0">
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((r) => {
              const cat = r.categoryId ? data.categories.find((c) => c.id === r.categoryId) : undefined
              const days = daysBetween(todayISO(), r.nextDueDate)
              return (
                <li key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-xl dark:bg-slate-800">{cat?.emoji ?? TX_META[r.type].emoji}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-slate-900 dark:text-white">{r.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {FREQUENCY_LABEL[r.frequency]} · {TX_META[r.type].label}
                      {cat ? ` · ${cat.name}` : ''} ·{' '}
                      <span className={cx('font-medium', days < 0 ? 'text-rose-600 dark:text-rose-400' : days <= 3 ? 'text-amber-600 dark:text-amber-400' : '')}>
                        {dueLabel(days)} ({parseISODate(r.nextDueDate).toLocaleDateString('en-US', { day: 'numeric', month: 'short' })})
                      </span>
                    </p>
                  </div>
                  <span className={cx('font-bold tabular-nums', r.type === 'income' ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-900 dark:text-white')}>
                    {formatMoney(r.amount, currency)}
                  </span>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="secondary"
                      className="px-3 py-2"
                      onClick={() =>
                        act(
                          'recurring',
                          (d) => markRecurringPaid(d, r.id),
                          <>
                            Logged <b>{r.name}</b> · next due moved forward
                          </>,
                        )
                      }
                    >
                      <CheckCircle2 size={16} /> {r.type === 'income' ? 'Received' : 'Mark paid'}
                    </Button>
                    <ItemActions onEdit={() => setEditing(r)} onDelete={() => del(r.id, r.name)} name={r.name} />
                  </div>
                </li>
              )
            })}
          </ul>
        </Card>
      )}
      <p className="text-xs text-slate-400 dark:text-slate-500">"Mark paid" logs a transaction dated today and moves the due date forward by one period.</p>

      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add recurring item' : 'Edit recurring item'}>
        {editing && <RecurringForm key={editing === 'new' ? 'new' : editing.id} item={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      </Sheet>
    </div>
  )
}

function RecurringForm({ item, onDone }: { item: RecurringItem | null; onDone: () => void }) {
  const { data, saveItem } = useApp()
  const currency = data.settings.currency
  const [name, setName] = useState(item?.name ?? '')
  const [type, setType] = useState<TxType>(item?.type ?? 'expense')
  const [categoryId, setCategoryId] = useState<string | null>(item?.categoryId ?? null)
  const [amount, setAmount] = useState(item?.amount ?? 0)
  const [frequency, setFrequency] = useState<Frequency>(item?.frequency ?? 'monthly')
  const [nextDue, setNextDue] = useState(item?.nextDueDate ?? todayISO())
  const [method, setMethod] = useState<PaymentMethod>(item?.method ?? data.meta.lastMethod)
  const [reminder, setReminder] = useState<ReminderOffset | null>(item?.reminder ?? null)
  const catKind = type === 'expense' || type === 'income' ? type : null
  const cats = data.categories.filter((c) => c.kind === catKind)
  const valid = name.trim().length > 0 && amount > 0 && !!nextDue && (!catKind || !!categoryId)

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (!valid) return
        saveItem('recurring', { id: item?.id ?? uid(), name: name.trim(), type, categoryId: catKind ? categoryId : null, amount, frequency, nextDueDate: nextDue, method, reminder })
        onDone()
      }}
    >
      <Field label="Name">
        <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="e.g. Electricity" />
      </Field>
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
        {TX_TYPES.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => {
              setType(t)
              if (data.categories.find((c) => c.id === categoryId)?.kind !== t) setCategoryId(null)
            }}
            className={cx('shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold', type === t ? 'text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300')}
            style={type === t ? { background: TX_META[t].color } : undefined}
          >
            {TX_META[t].short}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {catKind && (
          <Field label="Category">
            <SelectInput
              value={categoryId ?? ''}
              onChange={(v) => setCategoryId(v || null)}
              options={[{ value: '', label: 'Choose…' }, ...cats.map((c) => ({ value: c.id, label: `${c.emoji} ${c.name}` }))]}
            />
          </Field>
        )}
        <Field label="Amount">
          <MoneyInput value={amount} onChange={setAmount} currency={currency} />
        </Field>
        <Field label="Frequency">
          <SelectInput<Frequency> value={frequency} onChange={setFrequency} options={FREQUENCIES.map((f) => ({ value: f, label: FREQUENCY_LABEL[f] }))} />
        </Field>
        <Field label="Next due date">
          <DateInput value={nextDue} onChange={setNextDue} />
        </Field>
      </div>
      <div>
        <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Paid with</span>
        <MethodPicker value={method} onChange={setMethod} />
      </div>
      <ReminderPicker value={reminder} onChange={setReminder} />
      <FormActions onCancel={onDone} submitLabel={item ? 'Save' : 'Add recurring'} disabled={!valid} />
    </form>
  )
}
