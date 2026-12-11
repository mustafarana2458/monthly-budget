import { BellRing, CheckCircle2, HandCoins } from 'lucide-react'
import { useState } from 'react'
import { Button, Card, Field, Input, MoneyInput, Sheet, cx } from '../../components/ui'
import { DateInput, EmptyState, FormActions, ItemActions, KV, NumberInput, ProgressBar, SelectInput, TabHeader, useActionWithUndo, useDeleteWithUndo } from '../../components/wealthUi'
import { committeeCalc, committeeDefaultEnd, committeePaymentDate } from '../../lib/calc'
import { formatMoney } from '../../lib/currency'
import { daysBetween, parseISODate, todayISO } from '../../lib/dates'
import { uid } from '../../lib/id'
import type { Committee, ReminderOffset } from '../../lib/types'
import { payCommittee, receiveCommitteePot } from '../../lib/wealth'
import { OFFSET_LABEL } from '../../reminders/model'
import { ReminderPicker } from '../../reminders/ui'
import { useApp } from '../../store/AppStore'

const monthYear = (d: string) => parseISODate(d).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
const fullDate = (d: string) => parseISODate(d).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })
const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`

/** "in 23 days", "today", "this month", "2 months ago"… for the my-turn countdown. */
function turnCountdown(turnDate: string, received: boolean): string {
  if (received) return 'received'
  const days = daysBetween(todayISO(), turnDate)
  if (days === 0) return 'today!'
  if (days === 1) return 'tomorrow'
  if (days > 1 && days < 60) return `in ${days} days`
  if (days >= 60) return `in about ${Math.round(days / 30)} months`
  return turnDate.slice(0, 7) === todayISO().slice(0, 7) ? 'this month' : `${Math.round(-days / 30) || 1} month(s) ago`
}

export function CommitteesTab() {
  const { data } = useApp()
  const act = useActionWithUndo()
  const currency = data.settings.currency
  const [editing, setEditing] = useState<Committee | 'new' | null>(null)
  const del = useDeleteWithUndo('committees')

  const pay = (c: Committee) =>
    act(
      'committees',
      (d) => payCommittee(d, c.id, d.meta.lastMethod),
      <>
        Paid <b>{formatMoney(c.monthlyContribution, currency)}</b> to {c.name}
      </>,
    )

  const receive = (c: Committee) =>
    act(
      'committees',
      (d) => receiveCommitteePot(d, c.id),
      <>
        Received <b>{formatMoney(committeeCalc(c).totalPot, currency)}</b> from {c.name} — moved from Savings to Cash
      </>,
    )

  return (
    <div className="space-y-4">
      <TabHeader title="Committees (BC)" subtitle="Rotating savings: everyone pays monthly, one member takes the pot each month." addLabel="Add committee" onAdd={() => setEditing('new')} />

      {data.committees.length === 0 ? (
        <EmptyState emoji="🤝" title="No committees" text="Add a committee to track your contributions and when it's your turn." actionLabel="Add committee" onAction={() => setEditing('new')} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {data.committees.map((c) => {
            const k = committeeCalc(c)
            const done = c.paidMonths >= c.members
            const received = !!c.potReceivedDate
            const canReceive = !received && !!k.myTurnDate && k.myTurnDate.slice(0, 7) <= todayISO().slice(0, 7)
            return (
              <Card key={c.id} className={cx(k.isMyTurn && !received && 'ring-2 ring-emerald-500 dark:ring-emerald-400', done && 'opacity-70')}>
                {k.isMyTurn && !received && (
                  <div className="-mx-5 -mt-5 mb-4 rounded-t-3xl bg-gradient-to-r from-emerald-500 to-teal-500 px-5 py-2.5 text-sm font-bold text-white">
                    🎉 It's your turn this month — you receive {formatMoney(k.totalPot, currency)}!
                  </div>
                )}
                <div className="flex items-start gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-teal-50 text-xl dark:bg-teal-500/10">🤝</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold text-slate-900 dark:text-white">{c.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {formatMoney(c.monthlyContribution, currency)}/month · {c.members} members · due on the {ordinal(c.dueDay)}
                    </p>
                  </div>
                  <ItemActions onEdit={() => setEditing(c)} onDelete={() => del(c.id, c.name)} name={c.name} />
                </div>

                {canReceive && (
                  <Button className="mt-4 w-full" onClick={() => receive(c)}>
                    <HandCoins size={16} /> Receive pot · {formatMoney(k.totalPot, currency)}
                  </Button>
                )}
                {received && (
                  <p className="mt-4 rounded-2xl bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                    ✅ Pot received {monthYear(c.potReceivedDate!)}
                    {k.remaining > 0 && <> · {formatMoney(k.remaining, currency)} still to pay in</>}
                  </p>
                )}

                <ProgressBar pct={c.members > 0 ? c.paidMonths / c.members : 0} color="#14b8a6" className="mt-4" />
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {c.paidMonths} of {c.members} months paid · {k.remainingMonths} remaining
                </p>

                <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-sm sm:grid-cols-3">
                  <KV label="Started on">{fullDate(c.startDate)}</KV>
                  <KV label="Ends on">{k.endDate ? fullDate(k.endDate) : '—'}</KV>
                  <KV label="Next payment">{k.nextDue ? fullDate(k.nextDue) : 'All paid'}</KV>
                  <KV label="Total pot">{formatMoney(k.totalPot, currency)}</KV>
                  <KV label="Paid">{formatMoney(k.amountPaid, currency)}</KV>
                  <KV label="Remaining">{formatMoney(k.remaining, currency)}</KV>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    My turn: <b className="text-slate-700 dark:text-slate-200">month {c.myTurnMonth}</b>
                    {k.myTurnDate && (
                      <>
                        {' '}
                        · {fullDate(k.myTurnDate)} · <b className="text-emerald-700 dark:text-emerald-400">{turnCountdown(k.myTurnDate, received)}</b>
                      </>
                    )}
                  </span>
                  {!done && (
                    <Button variant="secondary" onClick={() => pay(c)}>
                      <CheckCircle2 size={16} /> Pay {k.nextDue ? monthYear(k.nextDue).split(' ')[0] : 'month'}
                    </Button>
                  )}
                </div>
                {c.reminder !== null && c.reminder !== undefined && !done && (
                  <p className="mt-2 flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                    <BellRing size={12} /> Reminder: {OFFSET_LABEL[c.reminder].toLowerCase()}
                  </p>
                )}
              </Card>
            )
          })}
        </div>
      )}
      <p className="text-xs text-slate-400 dark:text-slate-500">
        Contributions are logged as Saving transactions (with your last-used method), since the pot comes back to you. "Receive pot" moves it from Savings into Cash; contributions still owed after that show as committee dues, so net worth never counts it twice.
      </p>

      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add committee' : 'Edit committee'}>
        {editing && <CommitteeForm key={editing === 'new' ? 'new' : editing.id} item={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      </Sheet>
    </div>
  )
}

function CommitteeForm({ item, onDone }: { item: Committee | null; onDone: () => void }) {
  const { data, saveItem } = useApp()
  const currency = data.settings.currency
  const [name, setName] = useState(item?.name ?? '')
  const [monthly, setMonthly] = useState(item?.monthlyContribution ?? 0)
  const [members, setMembers] = useState(item?.members ?? 10)
  const [start, setStart] = useState(item?.startDate ?? todayISO())
  const [dueDay, setDueDay] = useState(item?.dueDay ?? Number((item?.startDate ?? todayISO()).slice(8, 10)))
  const [turn, setTurn] = useState(item?.myTurnMonth ?? 1)
  const [paid, setPaid] = useState(item?.paidMonths ?? 0)
  const [reminder, setReminder] = useState<ReminderOffset | null>(item?.reminder ?? null)
  const m = Math.max(1, Math.round(members))
  const autoEnd = start ? committeeDefaultEnd({ startDate: start, dueDay, members: m }) : ''
  // The end date follows start + months until the user types their own.
  const [endOverride, setEndOverride] = useState<string | null>(item && item.endDate && item.endDate !== committeeDefaultEnd(item) ? item.endDate : null)
  const end = endOverride ?? autoEnd

  const draft: Committee = {
    id: item?.id ?? uid(),
    name: name.trim(),
    monthlyContribution: monthly,
    members: m,
    startDate: start,
    endDate: end,
    dueDay,
    myTurnMonth: Math.min(turn, m),
    paidMonths: Math.min(Math.round(paid), m),
    potReceivedDate: item?.potReceivedDate ?? null,
    reminder,
  }
  const k = committeeCalc(draft)
  const valid = draft.name.length > 0 && monthly > 0 && members >= 2 && !!start && !!end && end >= start

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (!valid) return
        saveItem('committees', draft)
        onDone()
      }}
    >
      <Field label="Name">
        <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="e.g. Office BC" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Monthly contribution">
          <MoneyInput value={monthly} onChange={setMonthly} currency={currency} />
        </Field>
        <Field label="Members (= months)">
          <NumberInput value={members} onChange={setMembers} min={2} aria-label="Members" />
        </Field>
        <Field label="Start date">
          <DateInput value={start} onChange={setStart} />
        </Field>
        <Field label="Payment due day">
          <SelectInput
            value={String(dueDay)}
            onChange={(v) => setDueDay(Number(v))}
            options={Array.from({ length: 31 }, (_, i) => ({ value: String(i + 1), label: `${ordinal(i + 1)} of each month` }))}
          />
        </Field>
        <Field label="End date" hint={endOverride ? <button type="button" className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400" onClick={() => setEndOverride(null)}>Reset to {autoEnd ? fullDate(autoEnd) : 'auto'}</button> : 'Auto: start + number of months'}>
          <DateInput value={end} onChange={(v) => setEndOverride(v || null)} />
        </Field>
        <Field label="My turn">
          <SelectInput
            value={String(Math.min(turn, m))}
            onChange={(v) => setTurn(Number(v))}
            options={Array.from({ length: m }, (_, i) => ({ value: String(i + 1), label: `Month ${i + 1}${start ? ` · ${monthYear(committeePaymentDate({ startDate: start, dueDay }, i))}` : ''}` }))}
          />
        </Field>
        <Field label="Months paid">
          <NumberInput value={paid} onChange={setPaid} max={m} aria-label="Months paid" />
        </Field>
      </div>
      <ReminderPicker value={reminder} onChange={setReminder} />
      <div className="grid grid-cols-3 gap-2 rounded-2xl bg-slate-50 p-3 text-sm dark:bg-slate-800/60">
        <KV label="Total pot">{formatMoney(k.totalPot, currency)}</KV>
        <KV label="Next payment">{k.nextDue ? fullDate(k.nextDue) : '—'}</KV>
        <KV label="My turn">{k.myTurnDate ? fullDate(k.myTurnDate) : '—'}</KV>
      </div>
      <FormActions onCancel={onDone} submitLabel={item ? 'Save' : 'Add committee'} disabled={!valid} />
    </form>
  )
}
