import { BellRing, CheckCircle2 } from 'lucide-react'
import { useState } from 'react'
import { AnimatedMoney } from '../../components/AnimatedMoney'
import { Button, Card, Field, Input, MoneyInput, Sheet, cx, inputClass } from '../../components/ui'
import { DateInput, EmptyState, FormActions, ItemActions, KV, SelectInput, TabHeader, useActionWithUndo, useDeleteWithUndo } from '../../components/wealthUi'
import { formatMoney } from '../../lib/currency'
import { daysBetween, parseISODate, todayISO } from '../../lib/dates'
import { uid } from '../../lib/id'
import { dueLabel } from '../../lib/month'
import { FREQUENCIES, INSURANCE_TYPES, type Frequency, type InsurancePolicy, type InsuranceStatus, type InsuranceType, type ReminderOffset } from '../../lib/types'
import { FREQUENCY_LABEL, FREQUENCY_MONTHS, payPremium, yearlyPremium } from '../../lib/wealth'
import { OFFSET_LABEL } from '../../reminders/model'
import { ReminderPicker } from '../../reminders/ui'
import { useApp } from '../../store/AppStore'

const TYPE_EMOJI: Record<InsuranceType, string> = { Life: '❤️', Health: '🏥', Car: '🚗', Home: '🏠', Takaful: '🤲', Other: '🛡️' }
const STATUS_LABEL: Record<InsuranceStatus, string> = { active: 'Active', lapsed: 'Lapsed', matured: 'Matured' }
const STATUS_CLASS: Record<InsuranceStatus, string> = {
  active: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  lapsed: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
  matured: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
}
const fullDate = (d: string) => parseISODate(d).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })

export function InsuranceTab() {
  const { data } = useApp()
  const act = useActionWithUndo()
  const currency = data.settings.currency
  const [editing, setEditing] = useState<InsurancePolicy | 'new' | null>(null)
  const del = useDeleteWithUndo('insurance')
  const yearly = data.insurance.reduce((s, p) => s + yearlyPremium(p), 0)
  const active = data.insurance.filter((p) => p.status === 'active')
  const cover = active.reduce((s, p) => s + p.coverage, 0)

  const pay = (p: InsurancePolicy) =>
    act(
      'insurance',
      (d) => payPremium(d, p.id, d.meta.lastMethod),
      <>
        Paid <b>{formatMoney(p.premium, currency)}</b> premium for {p.name}
      </>,
    )

  return (
    <div className="space-y-4">
      <TabHeader title="Insurance" subtitle="Policies, premiums and renewals in one place." addLabel="Add policy" onAdd={() => setEditing('new')} />

      {data.insurance.length > 0 && (
        <Card className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total yearly premium</p>
            <AnimatedMoney value={Math.round(yearly)} className="text-2xl font-bold text-slate-900 dark:text-white" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Per month (average)</p>
            <AnimatedMoney value={Math.round(yearly / 12)} className="text-xl font-bold text-slate-900 dark:text-white" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Active cover</p>
            <p className="text-xl font-bold text-slate-900 dark:text-white">
              {formatMoney(cover, currency, { maxDecimals: 0 })} <span className="text-xs font-medium text-slate-500">· {active.length} active</span>
            </p>
          </div>
        </Card>
      )}

      {data.insurance.length === 0 ? (
        <EmptyState emoji="🛡️" title="No policies yet" text="Add life, health, car, home or takaful policies to track premiums and renewals." actionLabel="Add policy" onAction={() => setEditing('new')} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {data.insurance.map((p) => {
            const days = p.nextDueDate ? daysBetween(todayISO(), p.nextDueDate) : null
            return (
              <Card key={p.id} className={cx(p.status !== 'active' && 'opacity-75')}>
                <div className="flex items-start gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-50 text-xl dark:bg-sky-500/10">{TYPE_EMOJI[p.type]}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate font-bold text-slate-900 dark:text-white">{p.name}</p>
                      <span className={cx('rounded-full px-2 py-0.5 text-[11px] font-semibold', STATUS_CLASS[p.status])}>{STATUS_LABEL[p.status]}</span>
                    </div>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {p.type}
                      {p.insurer && ` · ${p.insurer}`}
                      {p.policyNumber && ` · #${p.policyNumber}`}
                    </p>
                  </div>
                  <ItemActions onEdit={() => setEditing(p)} onDelete={() => del(p.id, p.name)} name={p.name} />
                </div>
                <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2 text-sm sm:grid-cols-3">
                  <KV label="Coverage">{formatMoney(p.coverage, currency, { maxDecimals: 0 })}</KV>
                  <KV label={`Premium (${FREQUENCY_LABEL[p.frequency].toLowerCase()})`}>{formatMoney(p.premium, currency)}</KV>
                  <KV label="Per year">{formatMoney(Math.round(p.premium * (12 / FREQUENCY_MONTHS[p.frequency])), currency, { maxDecimals: 0 })}</KV>
                  <KV label="Next premium">{p.nextDueDate ? fullDate(p.nextDueDate) : '—'}</KV>
                  <KV label="Since">{p.startDate ? fullDate(p.startDate) : '—'}</KV>
                  <KV label="Nominee">{p.nominee || '—'}</KV>
                </div>
                {p.notes && <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">{p.notes}</p>}
                {p.status === 'active' && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <span className={cx('text-xs font-semibold', days !== null && days < 0 ? 'text-rose-600 dark:text-rose-400' : days !== null && days <= 7 ? 'text-amber-700 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400')}>
                      {days !== null ? dueLabel(days) : 'No due date set'}
                    </span>
                    <Button variant="secondary" onClick={() => pay(p)} disabled={p.premium <= 0}>
                      <CheckCircle2 size={16} /> Pay premium
                    </Button>
                  </div>
                )}
                {p.reminder !== null && p.reminder !== undefined && p.status === 'active' && (
                  <p className="mt-2 flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                    <BellRing size={12} /> Reminder: {OFFSET_LABEL[p.reminder].toLowerCase()}
                  </p>
                )}
              </Card>
            )
          })}
        </div>
      )}
      <p className="text-xs text-slate-400 dark:text-slate-500">"Pay premium" logs an Expense in the Insurance category (with your last-used method) and moves the next premium date forward.</p>

      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add policy' : 'Edit policy'}>
        {editing && <PolicyForm key={editing === 'new' ? 'new' : editing.id} item={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      </Sheet>
    </div>
  )
}

function PolicyForm({ item, onDone }: { item: InsurancePolicy | null; onDone: () => void }) {
  const { data, saveItem } = useApp()
  const currency = data.settings.currency
  const [name, setName] = useState(item?.name ?? '')
  const [insurer, setInsurer] = useState(item?.insurer ?? '')
  const [policyNumber, setPolicyNumber] = useState(item?.policyNumber ?? '')
  const [type, setType] = useState<InsuranceType>(item?.type ?? 'Health')
  const [coverage, setCoverage] = useState(item?.coverage ?? 0)
  const [premium, setPremium] = useState(item?.premium ?? 0)
  const [frequency, setFrequency] = useState<Frequency>(item?.frequency ?? 'yearly')
  const [start, setStart] = useState(item?.startDate ?? todayISO())
  const [nextDue, setNextDue] = useState(item?.nextDueDate ?? '')
  const [nominee, setNominee] = useState(item?.nominee ?? '')
  const [status, setStatus] = useState<InsuranceStatus>(item?.status ?? 'active')
  const [notes, setNotes] = useState(item?.notes ?? '')
  const [reminder, setReminder] = useState<ReminderOffset | null>(item?.reminder ?? null)
  const valid = name.trim().length > 0 && premium >= 0 && coverage >= 0

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (!valid) return
        saveItem('insurance', {
          id: item?.id ?? uid(),
          name: name.trim(),
          insurer: insurer.trim(),
          policyNumber: policyNumber.trim(),
          type,
          coverage,
          premium,
          frequency,
          startDate: start,
          nextDueDate: nextDue || null,
          nominee: nominee.trim(),
          status,
          notes: notes.trim(),
          reminder,
        })
        onDone()
      }}
    >
      <Field label="Policy name">
        <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={50} placeholder="e.g. Family health plan" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Insurer">
          <Input value={insurer} onChange={(e) => setInsurer(e.target.value)} maxLength={40} placeholder="Company" />
        </Field>
        <Field label="Policy number">
          <Input value={policyNumber} onChange={(e) => setPolicyNumber(e.target.value)} maxLength={40} />
        </Field>
        <Field label="Type">
          <SelectInput<InsuranceType> value={type} onChange={setType} options={INSURANCE_TYPES.map((t) => ({ value: t, label: `${TYPE_EMOJI[t]} ${t}` }))} />
        </Field>
        <Field label="Status">
          <SelectInput<InsuranceStatus> value={status} onChange={setStatus} options={(['active', 'lapsed', 'matured'] as const).map((s) => ({ value: s, label: STATUS_LABEL[s] }))} />
        </Field>
        <Field label="Coverage amount">
          <MoneyInput value={coverage} onChange={setCoverage} currency={currency} />
        </Field>
        <Field label="Premium">
          <MoneyInput value={premium} onChange={setPremium} currency={currency} />
        </Field>
        <Field label="Frequency">
          <SelectInput<Frequency> value={frequency} onChange={setFrequency} options={FREQUENCIES.map((f) => ({ value: f, label: FREQUENCY_LABEL[f] }))} />
        </Field>
        <Field label="Start date">
          <DateInput value={start} onChange={setStart} />
        </Field>
        <Field label="Next premium / renewal">
          <DateInput value={nextDue} onChange={setNextDue} />
        </Field>
        <Field label="Nominee">
          <Input value={nominee} onChange={(e) => setNominee(e.target.value)} maxLength={40} />
        </Field>
      </div>
      <Field label="Notes">
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} rows={2} className={cx(inputClass, 'resize-none')} placeholder="Anything worth remembering (claims, agent's number…)" />
      </Field>
      <ReminderPicker value={reminder} onChange={setReminder} />
      <FormActions onCancel={onDone} submitLabel={item ? 'Save' : 'Add policy'} disabled={!valid} />
    </form>
  )
}
