import { CheckCircle2 } from 'lucide-react'
import { useState } from 'react'
import { AnimatedMoney } from '../../components/AnimatedMoney'
import { Button, Card, Field, Input, MoneyInput, Sheet, cx } from '../../components/ui'
import { DateInput, EmptyState, FormActions, ItemActions, KV, NumberInput, ProgressBar, TabHeader, useActionWithUndo, useDeleteWithUndo } from '../../components/wealthUi'
import { installmentCalc } from '../../lib/calc'
import { formatMoney } from '../../lib/currency'
import { parseISODate, todayISO } from '../../lib/dates'
import { uid } from '../../lib/id'
import { daysBetween, dueLabel } from '../../lib/month'
import type { Installment, ReminderOffset } from '../../lib/types'
import { ReminderPicker } from '../../reminders/ui'
import { payInstallment } from '../../lib/wealth'
import { useApp } from '../../store/AppStore'

export function InstallmentsTab() {
  const { data } = useApp()
  const act = useActionWithUndo()
  const currency = data.settings.currency
  const [editing, setEditing] = useState<Installment | 'new' | null>(null)
  const del = useDeleteWithUndo('installments')
  const totalBalance = data.installments.reduce((s, i) => s + installmentCalc(i).balance, 0)
  const monthly = data.installments.filter((i) => i.paid < i.count).reduce((s, i) => s + installmentCalc(i).installmentAmount, 0)

  const pay = (i: Installment) =>
    act(
      'installments',
      (d) => payInstallment(d, i.id, d.meta.lastMethod),
      <>
        Paid <b>{formatMoney(Math.round(installmentCalc(i).installmentAmount), currency)}</b> for {i.item}
      </>,
    )

  return (
    <div className="space-y-4">
      <TabHeader title="Installments" subtitle="Things you're paying off in parts (phone, bike, appliances)." addLabel="Add installment" onAdd={() => setEditing('new')} />
      <div className="grid grid-cols-2 gap-3">
        <Card className="p-4">
          <p className="text-sm text-slate-500 dark:text-slate-400">Balance left</p>
          <AnimatedMoney value={Math.round(totalBalance)} className="text-xl font-bold text-slate-900 sm:text-2xl dark:text-white" />
        </Card>
        <Card className="p-4">
          <p className="text-sm text-slate-500 dark:text-slate-400">Per month</p>
          <AnimatedMoney value={Math.round(monthly)} className="text-xl font-bold text-slate-900 sm:text-2xl dark:text-white" />
        </Card>
      </div>

      {data.installments.length === 0 ? (
        <EmptyState emoji="🧾" title="No installments" text="Add something you're buying on installments to track what's left." actionLabel="Add installment" onAction={() => setEditing('new')} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {data.installments.map((i) => {
            const c = installmentCalc(i)
            const done = c.remainingCount === 0
            const days = c.nextDue ? daysBetween(todayISO(), c.nextDue) : null
            return (
              <Card key={i.id} className={cx(done && 'opacity-70')}>
                <div className="flex items-start gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-xl dark:bg-amber-500/10">🧾</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold text-slate-900 dark:text-white">{i.item}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {i.paid} of {i.count} paid{done && ' · Fully paid ✓'}
                    </p>
                  </div>
                  <ItemActions onEdit={() => setEditing(i)} onDelete={() => del(i.id, i.item)} name={i.item} />
                </div>
                <ProgressBar pct={i.count > 0 ? i.paid / i.count : 0} color="#f59e0b" className="mt-4" />
                <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
                  <KV label="Installment">{formatMoney(Math.round(c.installmentAmount), currency)}</KV>
                  <KV label="Balance">{formatMoney(Math.round(c.balance), currency)}</KV>
                  <KV label="Total">{formatMoney(i.totalAmount, currency)}</KV>
                </div>
                {!done && (
                  <div className="mt-4 flex items-center justify-between gap-3">
                    <span className={cx('text-xs font-medium', days !== null && days < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400')}>
                      {c.nextDue ? `${dueLabel(days!)} · ${parseISODate(c.nextDue).toLocaleDateString('en-US', { day: 'numeric', month: 'short' })}` : ''}
                    </span>
                    <Button variant="secondary" onClick={() => pay(i)}>
                      <CheckCircle2 size={16} /> Pay installment
                    </Button>
                  </div>
                )}
              </Card>
            )
          })}
        </div>
      )}
      <p className="text-xs text-slate-400 dark:text-slate-500">"Pay installment" logs a Debt Payment transaction with your last-used payment method.</p>

      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add installment' : 'Edit installment'}>
        {editing && <InstallmentForm key={editing === 'new' ? 'new' : editing.id} item={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      </Sheet>
    </div>
  )
}

function InstallmentForm({ item, onDone }: { item: Installment | null; onDone: () => void }) {
  const { data, saveItem } = useApp()
  const currency = data.settings.currency
  const [name, setName] = useState(item?.item ?? '')
  const [total, setTotal] = useState(item?.totalAmount ?? 0)
  const [down, setDown] = useState(item?.downPayment ?? 0)
  const [count, setCount] = useState(item?.count ?? 12)
  const [paid, setPaid] = useState(item?.paid ?? 0)
  const [start, setStart] = useState(item?.startDate ?? todayISO())
  const [reminder, setReminder] = useState<ReminderOffset | null>(item?.reminder ?? null)
  const draft: Installment = { id: item?.id ?? uid(), item: name.trim(), totalAmount: total, downPayment: down, count: Math.round(count), paid: Math.round(paid), startDate: start, reminder }
  const c = installmentCalc(draft)
  const valid = draft.item.length > 0 && total > 0 && down <= total && draft.count >= 1 && draft.paid <= draft.count && !!start

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (!valid) return
        saveItem('installments', draft)
        onDone()
      }}
    >
      <Field label="Item">
        <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="e.g. iPhone" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Total amount">
          <MoneyInput value={total} onChange={setTotal} currency={currency} />
        </Field>
        <Field label="Down payment">
          <MoneyInput value={down} onChange={setDown} currency={currency} />
        </Field>
        <Field label="Number of installments">
          <NumberInput value={count} onChange={setCount} min={1} aria-label="Number of installments" />
        </Field>
        <Field label="Already paid">
          <NumberInput value={paid} onChange={setPaid} max={count} aria-label="Installments already paid" />
        </Field>
        <Field label="First installment due">
          <DateInput value={start} onChange={setStart} />
        </Field>
      </div>
      <div className="grid grid-cols-3 gap-2 rounded-2xl bg-slate-50 p-3 text-sm dark:bg-slate-800/60">
        <KV label="Installment">{formatMoney(Math.round(c.installmentAmount), currency)}</KV>
        <KV label="Balance">{formatMoney(Math.round(c.balance), currency)}</KV>
        <KV label="Next due">{c.nextDue ? parseISODate(c.nextDue).toLocaleDateString('en-US', { day: 'numeric', month: 'short' }) : '—'}</KV>
      </div>
      <ReminderPicker value={reminder} onChange={setReminder} />
      <FormActions onCancel={onDone} submitLabel={item ? 'Save' : 'Add installment'} disabled={!valid} />
    </form>
  )
}
