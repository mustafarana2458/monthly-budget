import { Bell, BellRing, CalendarPlus } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, Card, Field, Sheet, cx } from '../components/ui'
import { SelectInput } from '../components/wealthUi'
import { formatMoney } from '../lib/currency'
import { todayISO } from '../lib/dates'
import { REMINDER_OFFSETS, type ReminderOffset } from '../lib/types'
import { useApp } from '../store/AppStore'
import { browserNotificationChannel, deliverDue, notificationPermission, requestNotificationPermission } from './channels'
import { downloadIcs } from './ics'
import { OFFSET_LABEL, activeReminders, collectReminders, reminderWhen, type Reminder } from './model'

export function useReminders() {
  const { data } = useApp()
  const today = todayISO()
  return useMemo(() => {
    const all = collectReminders(data, today)
    return { all, active: activeReminders(all) }
  }, [data, today])
}

/** "Remind me" select used in every form that has a due date. */
export function ReminderPicker({ value, onChange }: { value: ReminderOffset | null | undefined; onChange: (v: ReminderOffset | null) => void }) {
  return (
    <Field label="Remind me" hint="Shows on Home and in the bell. Add it to your calendar for alerts when Paisa is closed.">
      <SelectInput
        value={value === null || value === undefined ? 'off' : String(value)}
        onChange={(v) => onChange(v === 'off' ? null : (Number(v) as ReminderOffset))}
        options={[{ value: 'off', label: 'No reminder' }, ...REMINDER_OFFSETS.map((o) => ({ value: String(o), label: OFFSET_LABEL[o] }))]}
      />
    </Field>
  )
}

const STATUS_TONE: Record<Reminder['status'], string> = {
  overdue: 'text-rose-600 dark:text-rose-400',
  due: 'text-amber-700 dark:text-amber-400',
  upcoming: 'text-slate-500 dark:text-slate-400',
}

export function ReminderRow({ r }: { r: Reminder }) {
  const currency = useApp().data.settings.currency
  return (
    <li className="flex items-center gap-3 py-2.5">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-lg dark:bg-slate-800">{r.emoji}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium text-slate-900 dark:text-white">{r.title}</p>
        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
          <span className={cx('font-semibold', STATUS_TONE[r.status])}>{reminderWhen(r)}</span> · {r.detail}
        </p>
      </div>
      <span className={cx('shrink-0 text-sm font-semibold tabular-nums', r.direction === 'in' ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-900 dark:text-white')}>
        {r.direction === 'in' ? '+' : ''}
        {formatMoney(r.amount, currency, { maxDecimals: 0 })}
      </span>
      <button
        type="button"
        onClick={() => downloadIcs(r, currency)}
        className="shrink-0 rounded-full p-2 text-slate-500 hover:bg-emerald-50 hover:text-emerald-700 dark:hover:bg-emerald-500/10 dark:hover:text-emerald-300"
        aria-label={`Add ${r.title} to calendar`}
        title="Add to Calendar"
      >
        <CalendarPlus size={18} />
      </button>
    </li>
  )
}

function NotificationToggle() {
  const [perm, setPerm] = useState(notificationPermission)
  if (perm === 'granted' || perm === 'unsupported') return null
  if (perm === 'denied')
    return <p className="text-xs text-slate-500 dark:text-slate-400">Notifications are blocked for this site. Allow them in your browser settings, or use Add to Calendar.</p>
  return (
    <Button variant="secondary" className="!px-3 !py-1.5 text-xs" onClick={async () => setPerm(await requestNotificationPermission())}>
      <BellRing size={14} /> Notify me when I open Paisa
    </Button>
  )
}

function ReminderList({ list, limit }: { list: Reminder[]; limit?: number }) {
  const shown = limit ? list.slice(0, limit) : list
  return (
    <ul className="divide-y divide-slate-100 dark:divide-slate-800">
      {shown.map((r) => (
        <ReminderRow key={r.id} r={r} />
      ))}
    </ul>
  )
}

function EmptyReminders() {
  return (
    <p className="py-4 text-center text-sm text-slate-500 dark:text-slate-400">
      No reminders yet. Turn one on for a bill, installment, loan, committee or insurance premium in{' '}
      <Link to="/wealth?tab=recurring" className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400">
        Goals & Wealth
      </Link>
      .
    </p>
  )
}

/** Home: what's due or overdue first, then the next ones coming up. */
export function RemindersCard() {
  const { all, active } = useReminders()
  const [open, setOpen] = useState(false)
  const soon = all.filter((r) => r.status === 'upcoming' && r.daysUntil <= 30)
  const list = [...active, ...soon]

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
          <Bell size={18} /> Reminders
          {active.length > 0 && <span className="rounded-full bg-rose-500 px-2 py-0.5 text-xs font-bold text-white">{active.length}</span>}
        </h2>
        <NotificationToggle />
      </div>
      {all.length === 0 ? (
        <EmptyReminders />
      ) : list.length === 0 ? (
        <p className="py-4 text-center text-sm text-slate-500 dark:text-slate-400">Nothing due in the next 30 days. 🎉</p>
      ) : (
        <div className="mt-2">
          <ReminderList list={list} limit={6} />
        </div>
      )}
      {all.length > 0 && (list.length > 6 || all.length > list.length) && (
        <button onClick={() => setOpen(true)} className="mt-2 text-sm font-semibold text-emerald-600 hover:underline dark:text-emerald-400">
          See all {all.length} reminders
        </button>
      )}
      <RemindersSheet open={open} onClose={() => setOpen(false)} />
    </Card>
  )
}

export function RemindersSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { all } = useReminders()
  return (
    <Sheet open={open} onClose={onClose} title="Reminders">
      <div className="mb-2">
        <NotificationToggle />
      </div>
      {all.length === 0 ? <EmptyReminders /> : <ReminderList list={all} />}
      <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
        <CalendarPlus size={12} className="inline" /> adds a repeating event with an alarm to your phone's calendar, so it reminds you even when Paisa is closed.
      </p>
    </Sheet>
  )
}

/** Bell with a badge for anything due or overdue. */
export function ReminderBell({ className }: { className?: string }) {
  const { active } = useReminders()
  const [open, setOpen] = useState(false)
  const n = active.length
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cx('relative rounded-full p-2 text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800', className)}
        aria-label={n ? `Reminders, ${n} due` : 'Reminders'}
      >
        {n ? <BellRing size={20} /> : <Bell size={20} />}
        {n > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[11px] font-bold text-white ring-2 ring-slate-50 dark:ring-slate-950">
            {n > 9 ? '9+' : n}
          </span>
        )}
      </button>
      <RemindersSheet open={open} onClose={() => setOpen(false)} />
    </>
  )
}

/** On app open (once unlocked): notify about due items through every available channel. */
export function DueNotifier({ enabled }: { enabled: boolean }) {
  const { active } = useReminders()
  const [sent, setSent] = useState(false)
  useEffect(() => {
    if (!enabled || sent) return
    setSent(true)
    deliverDue(active, [browserNotificationChannel], todayISO())
  }, [enabled, sent, active])
  return null
}
