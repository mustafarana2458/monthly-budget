import { HandCoins } from 'lucide-react'
import { useState } from 'react'
import { AnimatedMoney } from '../../components/AnimatedMoney'
import { Button, Card, Field, Input, MoneyInput, Segmented, Sheet, cx } from '../../components/ui'
import { CheckRow, DateInput, EmptyState, FormActions, ItemActions, KV, MethodPicker, ProgressBar, SelectInput, TabHeader, useActionWithUndo, useDeleteWithUndo } from '../../components/wealthUi'
import { loanOutstanding } from '../../lib/calc'
import { formatMoney } from '../../lib/currency'
import { parseISODate, todayISO } from '../../lib/dates'
import { uid } from '../../lib/id'
import { daysBetween, dueLabel } from '../../lib/month'
import type { Loan, LoanDirection, LoanStatus, PaymentMethod, ReminderOffset } from '../../lib/types'
import { ReminderPicker } from '../../reminders/ui'
import { recordLoanPayment } from '../../lib/wealth'
import { useApp } from '../../store/AppStore'

const shortDate = (d: string) => parseISODate(d).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })

export function LoansTab() {
  const { data } = useApp()
  const [editing, setEditing] = useState<Loan | 'new' | null>(null)
  const [paying, setPaying] = useState<Loan | null>(null)
  const del = useDeleteWithUndo('loans')
  const given = data.loans.filter((l) => l.direction === 'given').reduce((s, l) => s + loanOutstanding(l), 0)
  const taken = data.loans.filter((l) => l.direction === 'taken').reduce((s, l) => s + loanOutstanding(l), 0)
  const loans = [...data.loans].sort((a, b) => (a.status === b.status ? (a.nextDueDate ?? '9').localeCompare(b.nextDueDate ?? '9') : a.status === 'active' ? -1 : 1))

  return (
    <div className="space-y-4">
      <TabHeader title="Loans" subtitle="Money you've lent and money you owe." addLabel="Add loan" onAdd={() => setEditing('new')} />
      <div className="grid grid-cols-2 gap-3">
        <Card className="p-4">
          <p className="text-sm text-slate-500 dark:text-slate-400">Owed to you</p>
          <AnimatedMoney value={given} className="text-xl font-bold text-emerald-600 sm:text-2xl dark:text-emerald-400" />
        </Card>
        <Card className="p-4">
          <p className="text-sm text-slate-500 dark:text-slate-400">You owe</p>
          <AnimatedMoney value={taken} className="text-xl font-bold text-rose-600 sm:text-2xl dark:text-rose-400" />
        </Card>
      </div>

      {loans.length === 0 ? (
        <EmptyState emoji="🤝" title="No loans" text="Track money you've lent to friends or borrowed from a bank or family." actionLabel="Add loan" onAction={() => setEditing('new')} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {loans.map((l) => (
            <LoanCard key={l.id} loan={l} onEdit={() => setEditing(l)} onDelete={() => del(l.id, `loan with ${l.party}`)} onPay={() => setPaying(l)} />
          ))}
        </div>
      )}

      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add loan' : 'Edit loan'}>
        {editing && <LoanForm key={editing === 'new' ? 'new' : editing.id} loan={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      </Sheet>
      <Sheet open={!!paying} onClose={() => setPaying(null)} title={paying?.direction === 'given' ? `Repayment from ${paying?.party}` : `Pay ${paying?.party ?? ''}`}>
        {paying && <PaymentForm key={paying.id} loan={paying} onDone={() => setPaying(null)} />}
      </Sheet>
    </div>
  )
}

function LoanCard({ loan: l, onEdit, onDelete, onPay }: { loan: Loan; onEdit: () => void; onDelete: () => void; onPay: () => void }) {
  const currency = useApp().data.settings.currency
  const outstanding = loanOutstanding(l)
  const given = l.direction === 'given'
  const closed = l.status === 'closed'
  const days = l.nextDueDate ? daysBetween(todayISO(), l.nextDueDate) : null

  return (
    <Card className={cx(closed && 'opacity-60')}>
      <div className="flex items-start gap-3">
        <span className={cx('flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-xl', given ? 'bg-emerald-50 dark:bg-emerald-500/10' : 'bg-rose-50 dark:bg-rose-500/10')}>
          {given ? '🤲' : '🏦'}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold text-slate-900 dark:text-white">{l.party}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            <span className={cx('font-semibold', given ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400')}>{given ? 'Given' : 'Taken'}</span> · {shortDate(l.date)}
            {closed && ' · Closed ✓'}
          </p>
        </div>
        <ItemActions onEdit={onEdit} onDelete={onDelete} name={`loan with ${l.party}`} />
      </div>
      <div className="mt-4 flex items-baseline justify-between">
        <span className="text-sm text-slate-500 dark:text-slate-400">Outstanding</span>
        <AnimatedMoney value={outstanding} className="text-2xl font-bold text-slate-900 dark:text-white" />
      </div>
      <ProgressBar pct={l.principal > 0 ? l.repaid / l.principal : 0} color={given ? '#10b981' : '#f43f5e'} className="mt-2" />
      <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
        <KV label="Principal">{formatMoney(l.principal, currency)}</KV>
        <KV label="Repaid">{formatMoney(l.repaid, currency)}</KV>
        <KV label="Monthly">{l.monthlyPayment > 0 ? formatMoney(l.monthlyPayment, currency) : '—'}</KV>
      </div>
      {!closed && (
        <div className="mt-4 flex items-center justify-between gap-3">
          <span className={cx('text-xs font-medium', days !== null && days < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400')}>
            {l.nextDueDate ? `${dueLabel(days!)} · ${shortDate(l.nextDueDate)}` : 'No due date'}
          </span>
          <Button variant="secondary" onClick={onPay}>
            <HandCoins size={16} /> {given ? 'Record repayment' : 'Record payment'}
          </Button>
        </div>
      )}
    </Card>
  )
}

function PaymentForm({ loan, onDone }: { loan: Loan; onDone: () => void }) {
  const { data } = useApp()
  const act = useActionWithUndo()
  const currency = data.settings.currency
  const outstanding = loanOutstanding(loan)
  const [amount, setAmount] = useState(Math.min(loan.monthlyPayment || outstanding, outstanding))
  const [method, setMethod] = useState<PaymentMethod>(data.meta.lastMethod)
  const given = loan.direction === 'given'
  const valid = amount > 0 && amount <= outstanding

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (!valid) return
        act('loans', (d) => recordLoanPayment(d, loan.id, amount, method), <>Recorded <b>{formatMoney(amount, currency)}</b> {given ? `from ${loan.party}` : `to ${loan.party}`}</>)
        onDone()
      }}
    >
      <MoneyInput big autoFocus value={amount} onChange={setAmount} currency={currency} />
      <p className="text-sm text-slate-500 dark:text-slate-400">
        Outstanding {formatMoney(outstanding, currency)}. This logs {given ? 'an Income' : 'a Debt Payment'} transaction and moves the next due date forward a month.
        {amount > outstanding && <span className="block font-medium text-rose-600"> That's more than what's outstanding.</span>}
      </p>
      <MethodPicker value={method} onChange={setMethod} />
      <FormActions onCancel={onDone} submitLabel="Record" disabled={!valid} />
    </form>
  )
}

function LoanForm({ loan, onDone }: { loan: Loan | null; onDone: () => void }) {
  const { data, saveItem } = useApp()
  const currency = data.settings.currency
  const [party, setParty] = useState(loan?.party ?? '')
  const [direction, setDirection] = useState<LoanDirection>(loan?.direction ?? 'given')
  const [date, setDate] = useState(loan?.date ?? todayISO())
  const [principal, setPrincipal] = useState(loan?.principal ?? 0)
  const [repaid, setRepaid] = useState(loan?.repaid ?? 0)
  const [monthly, setMonthly] = useState(loan?.monthlyPayment ?? 0)
  const [nextDue, setNextDue] = useState(loan?.nextDueDate ?? '')
  const [status, setStatus] = useState<LoanStatus>(loan?.status ?? 'active')
  const [cashMoved, setCashMoved] = useState(loan ? !!loan.cashMoved : true)
  const [reminder, setReminder] = useState<ReminderOffset | null>(loan?.reminder ?? null)
  const valid = party.trim().length > 0 && principal > 0 && repaid <= principal

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (!valid) return
        saveItem('loans', { id: loan?.id ?? uid(), party: party.trim(), direction, date, principal, repaid, monthlyPayment: monthly, nextDueDate: nextDue || null, status, cashMoved, reminder })
        onDone()
      }}
    >
      <Segmented<LoanDirection>
        value={direction}
        onChange={setDirection}
        options={[
          { value: 'given', label: '🤲 I lent money' },
          { value: 'taken', label: '🏦 I borrowed' },
        ]}
      />
      <Field label={direction === 'given' ? 'Lent to' : 'Borrowed from'}>
        <Input autoFocus value={party} onChange={(e) => setParty(e.target.value)} maxLength={40} placeholder={direction === 'given' ? 'e.g. Ali' : 'e.g. Meezan Bank'} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date">
          <DateInput value={date} onChange={setDate} />
        </Field>
        <Field label="Principal">
          <MoneyInput value={principal} onChange={setPrincipal} currency={currency} />
        </Field>
        <Field label="Repaid so far" hint={repaid > principal ? 'More than the principal' : undefined}>
          <MoneyInput value={repaid} onChange={setRepaid} currency={currency} />
        </Field>
        <Field label="Monthly payment">
          <MoneyInput value={monthly} onChange={setMonthly} currency={currency} />
        </Field>
        <Field label="Next due date">
          <DateInput value={nextDue} onChange={setNextDue} />
        </Field>
        <Field label="Status">
          <SelectInput<LoanStatus>
            value={status}
            onChange={setStatus}
            options={[
              { value: 'active', label: 'Active' },
              { value: 'closed', label: 'Closed' },
            ]}
          />
        </Field>
      </div>
      <CheckRow
        checked={cashMoved}
        onChange={setCashMoved}
        label={direction === 'given' ? 'This money left my cash' : 'This money came into my cash'}
        hint="Untick if your opening balance already reflects this loan. Keeps net worth from counting it twice."
      />
      <p className="rounded-2xl bg-slate-50 p-3 text-sm dark:bg-slate-800/60">
        Outstanding: <b>{formatMoney(status === 'closed' ? 0 : Math.max(0, principal - repaid), currency)}</b>
      </p>
      <ReminderPicker value={reminder} onChange={setReminder} />
      <FormActions onCancel={onDone} submitLabel={loan ? 'Save loan' : 'Add loan'} disabled={!valid} />
    </form>
  )
}
