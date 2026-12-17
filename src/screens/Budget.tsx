import { AlertTriangle, ChevronLeft, ChevronRight, Copy, RotateCcw, Save } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { AnimatedMoney } from '../components/AnimatedMoney'
import { SplitDonut } from '../components/SplitDonut'
import { SplitEditor } from '../components/SplitEditor'
import { useToast } from '../components/Toast'
import { Button, Card, MoneyInput, cx } from '../components/ui'
import { bucketAmount, bucketTotal } from '../lib/calc'
import { formatMoney } from '../lib/currency'
import { addMonths, monthKey, monthLabel } from '../lib/dates'
import { DEFAULT_BUCKETS, SPLIT_PRESETS } from '../lib/defaults'
import { limitFor, monthSummary } from '../lib/month'
import { STATUS_META, bucketRows, categoryRows, type PlanRow } from '../lib/plan'
import type { Bucket } from '../lib/types'
import { useApp } from '../store/AppStore'

export function BudgetScreen() {
  const currentMonth = monthKey(new Date())
  const [month, setMonth] = useState(currentMonth)
  const shift = (delta: number) => setMonth((m) => monthKey(addMonths(`${m}-01`, delta)))

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Budget Plan</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Plan where your salary goes, then compare with what really happened.</p>
        </div>
        <div className="flex items-center gap-1 rounded-full bg-white p-1 shadow-sm ring-1 ring-slate-900/5 dark:bg-slate-900 dark:ring-white/10">
          <button onClick={() => shift(-1)} className="rounded-full p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Previous month">
            <ChevronLeft size={18} />
          </button>
          <span className="min-w-32 text-center text-sm font-semibold">{monthLabel(month)}</span>
          <button onClick={() => shift(1)} className="rounded-full p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Next month">
            <ChevronRight size={18} />
          </button>
          {month !== currentMonth && (
            <button onClick={() => setMonth(currentMonth)} className="rounded-full bg-accent-600 px-3 py-1.5 text-xs font-semibold text-on-accent">
              Today
            </button>
          )}
        </div>
      </header>

      <SalarySplitCard />
      <CategoryLimitsCard month={month} />
      <PlanVsActualCard month={month} />
    </div>
  )
}

function SectionTitle({ title, subtitle, action }: { title: string; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">{title}</h2>
        {subtitle && <p className="text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

// ---------- 1. Salary split ----------

function SalarySplitCard() {
  const { data, setBuckets, updateSettings } = useApp()
  const toast = useToast()
  const currency = data.settings.currency
  const [draft, setDraft] = useState<Bucket[]>(data.buckets)
  const [salary, setSalary] = useState(data.settings.monthlySalary)

  const total = bucketTotal(draft)
  const dirty = salary !== data.settings.monthlySalary || draft.some((b, i) => b.percent !== data.buckets[i]?.percent)

  const save = () => {
    const before = { buckets: data.buckets, salary: data.settings.monthlySalary }
    setBuckets(draft)
    updateSettings({ monthlySalary: salary })
    toast({
      message: 'Salary plan saved',
      action: {
        label: 'Undo',
        onClick: () => {
          setBuckets(before.buckets)
          updateSettings({ monthlySalary: before.salary })
          setDraft(before.buckets)
          setSalary(before.salary)
        },
      },
    })
  }

  const applyPreset = (percents: Record<string, number>) => setDraft(draft.map((b) => ({ ...b, percent: percents[b.id] ?? 0 })))

  return (
    <Card className="p-6">
      <SectionTitle title="Salary split" subtitle="How every month's salary is divided. Must add up to 100%." />
      <div className="grid gap-8 md:grid-cols-[220px_1fr]">
        <div className="flex flex-col items-center gap-4">
          <SplitDonut buckets={draft} salary={salary} size={210} />
          <div className="flex flex-wrap justify-center gap-1.5">
            {SPLIT_PRESETS.map((p) => (
              <button
                key={p.id}
                onClick={() => applyPreset(p.id === 'custom' ? Object.fromEntries(DEFAULT_BUCKETS.map((b) => [b.id, b.percent])) : p.percents)}
                className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                title={p.description}
              >
                {p.id === 'custom' ? '50/20/15/10/5' : p.label.replace(/ /g, '')}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-5">
          <label className="block max-w-xs">
            <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Monthly salary (take-home)</span>
            <MoneyInput value={salary} onChange={setSalary} currency={currency} />
          </label>
          <SplitEditor buckets={draft} onChange={setDraft} salary={salary} currency={currency} />
          <div className="flex flex-wrap gap-2">
            <Button onClick={save} disabled={!dirty || total !== 100}>
              <Save size={16} /> Save plan
            </Button>
            {dirty && (
              <Button
                variant="ghost"
                onClick={() => {
                  setDraft(data.buckets)
                  setSalary(data.settings.monthlySalary)
                }}
              >
                <RotateCcw size={16} /> Discard changes
              </Button>
            )}
          </div>
        </div>
      </div>
    </Card>
  )
}

// ---------- 2. Category limits ----------

function CategoryLimitsCard({ month }: { month: string }) {
  const { data, setMonthLimit, setMonthLimits } = useApp()
  const toast = useToast()
  const currency = data.settings.currency
  const salary = data.settings.monthlySalary
  const prevMonth = monthKey(addMonths(`${month}-01`, -1))
  const expenseCats = data.categories.filter((c) => c.kind === 'expense')
  const s = useMemo(() => monthSummary(data, month), [data, month])
  const spentBy = new Map(s.byCategory.map((c) => [c.category.id, c.spent]))

  const limitsTotal = expenseCats.reduce((sum, c) => sum + limitFor(data, c, month), 0)
  const spendBuckets = data.buckets.filter((b) => expenseCats.some((c) => c.bucketId === b.id))
  const spendPlan = spendBuckets.reduce((sum, b) => sum + bucketAmount(salary, b.percent), 0)
  const prevLimits = Object.fromEntries(expenseCats.map((c) => [c.id, limitFor(data, c, prevMonth)]))
  const prevHasLimits = Object.values(prevLimits).some((v) => v > 0)

  const copyPrev = () => {
    const before = data.monthlyLimits[month] ?? {}
    setMonthLimits(month, prevLimits)
    toast({ message: `Copied ${monthLabel(prevMonth, 'short')} limits`, action: { label: 'Undo', onClick: () => setMonthLimits(month, before) } })
  }

  return (
    <Card className="p-6">
      <SectionTitle
        title={`Category limits · ${monthLabel(month)}`}
        subtitle="The most you want to spend in each category this month."
        action={
          <Button variant="secondary" onClick={copyPrev} disabled={!prevHasLimits} title={prevHasLimits ? undefined : `No limits set in ${monthLabel(prevMonth)}`}>
            <Copy size={16} /> Copy {monthLabel(prevMonth, 'short')} limits
          </Button>
        }
      />

      <div className="mb-5 rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/50">
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
          <span className="text-slate-600 dark:text-slate-300">
            Total limits <AnimatedMoney value={limitsTotal} className="font-bold text-slate-900 dark:text-white" />
          </span>
          <span className="text-slate-500 dark:text-slate-400">
            Spending plan ({spendBuckets.map((b) => b.name).join(' + ') || 'none'}) {formatMoney(spendPlan, currency)}
          </span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
          <div
            className={cx('h-full rounded-full transition-all duration-500', limitsTotal > spendPlan ? 'bg-rose-500' : 'bg-emerald-500')}
            style={{ width: `${spendPlan > 0 ? Math.min(limitsTotal / spendPlan, 1) * 100 : limitsTotal > 0 ? 100 : 0}%` }}
          />
        </div>
        {limitsTotal > spendPlan && spendPlan > 0 && (
          <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
            <AlertTriangle size={14} /> Your limits are {formatMoney(limitsTotal - spendPlan, currency)} more than your spending plan.
          </p>
        )}
      </div>

      <div className="space-y-5">
        {spendBuckets.map((b) => {
          const cats = expenseCats.filter((c) => c.bucketId === b.id)
          const bucketLimits = cats.reduce((sum, c) => sum + limitFor(data, c, month), 0)
          const plan = bucketAmount(salary, b.percent)
          return (
            <div key={b.id}>
              <div className="mb-2 flex items-center justify-between text-xs font-semibold uppercase tracking-wide">
                <span className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                  <span className="h-2 w-2 rounded-full" style={{ background: b.color }} />
                  {b.name}
                </span>
                <span className={cx('normal-case tracking-normal', bucketLimits > plan ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400')}>
                  {formatMoney(bucketLimits, currency)} of {formatMoney(plan, currency)}
                </span>
              </div>
              <ul className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2">
                {cats.map((c) => (
                  <li key={c.id} className="flex items-center gap-3 rounded-2xl bg-slate-50 px-3 py-2 dark:bg-slate-800/50">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-lg" style={{ background: `${c.color}22` }}>
                      {c.emoji}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900 dark:text-white">{c.name}</p>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">Spent {formatMoney(spentBy.get(c.id) ?? 0, currency)}</p>
                    </div>
                    <MoneyInput
                      key={`${month}-${c.id}`}
                      className="w-32 shrink-0 sm:w-36"
                      value={limitFor(data, c, month)}
                      onChange={(n) => setMonthLimit(month, c.id, n)}
                      currency={currency}
                    />
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </div>
      <p className="mt-4 text-xs text-slate-400 dark:text-slate-500">
        These limits apply to {monthLabel(month)} only. A month you haven't set uses the default limits from Settings → Categories.
      </p>
    </Card>
  )
}

// ---------- 3. Plan vs actual ----------

function PlanVsActualCard({ month }: { month: string }) {
  const { data } = useApp()
  const s = useMemo(() => monthSummary(data, month), [data, month])
  const buckets = bucketRows(data, s)
  const cats = categoryRows(s).sort((a, b) => b.actual - a.actual)

  return (
    <Card className="p-6">
      <SectionTitle title={`Plan vs Actual · ${monthLabel(month)}`} subtitle="Positive variance is good: under budget for spending, ahead of plan for saving, investing and debt." />
      <PlanTable title="By bucket" rows={buckets} />
      <div className="h-6" />
      {cats.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">No category limits or expenses in {monthLabel(month)} yet.</p>
      ) : (
        <PlanTable title="By category" rows={cats} showTotal />
      )}
    </Card>
  )
}

function PlanTable({ title, rows, showTotal }: { title: string; rows: PlanRow[]; showTotal?: boolean }) {
  const currency = useApp().data.settings.currency
  const money = (n: number) => formatMoney(n, currency, { maxDecimals: 0 })
  const signed = (n: number) => formatMoney(Math.round(n), currency, { signed: true })
  const total = rows.reduce((t, r) => ({ budget: t.budget + r.budget, actual: t.actual + r.actual, variance: t.variance + r.variance }), { budget: 0, actual: 0, variance: 0 })
  const cols = 'md:grid md:grid-cols-[minmax(0,1fr)_8.5rem_8.5rem_8.5rem_7rem] md:items-center md:gap-3'

  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-300">{title}</h3>
      <div className={cx('hidden px-3 pb-2 text-xs font-semibold uppercase tracking-wide text-slate-400', cols)}>
        <span>Item</span>
        <span className="text-right">Budget</span>
        <span className="text-right">Actual</span>
        <span className="text-right">Variance</span>
        <span className="text-right">Status</span>
      </div>
      <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl ring-1 ring-slate-100 dark:divide-slate-800 dark:ring-slate-800">
        {rows.map((r) => (
          <li key={r.id} className={cx('px-3 py-3', cols)}>
            <div className="flex items-center justify-between gap-2 md:justify-start">
              <span className="flex min-w-0 items-center gap-2 font-medium text-slate-900 dark:text-white">
                {r.emoji ? <span>{r.emoji}</span> : <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: r.color }} />}
                <span className="truncate">{r.label}</span>
                {r.kind === 'goal' && <span className="text-xs font-normal text-slate-400">target</span>}
              </span>
              <StatusPill status={r.status} className="md:hidden" />
            </div>
            <div className="mt-1.5 grid grid-cols-3 gap-2 text-sm tabular-nums md:contents">
              <Cell label="Budget">{money(r.budget)}</Cell>
              <Cell label="Actual">{money(r.actual)}</Cell>
              <Cell label="Variance">
                <span className={r.variance >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>{signed(r.variance)}</span>
              </Cell>
            </div>
            <div className="hidden text-right md:block">
              <StatusPill status={r.status} />
            </div>
          </li>
        ))}
        {showTotal && (
          <li className={cx('bg-slate-50 px-3 py-3 font-semibold dark:bg-slate-800/50', cols)}>
            <span className="text-slate-900 dark:text-white">Total</span>
            <div className="mt-1.5 grid grid-cols-3 gap-2 text-sm tabular-nums md:contents">
              <Cell label="Budget">{money(total.budget)}</Cell>
              <Cell label="Actual">{money(total.actual)}</Cell>
              <Cell label="Variance">
                <span className={total.variance >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>{signed(total.variance)}</span>
              </Cell>
            </div>
            <span className="hidden md:block" />
          </li>
        )}
      </ul>
    </div>
  )
}

function Cell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="md:text-right">
      <span className="block text-[11px] text-slate-400 md:hidden">{label}</span>
      <span className="text-slate-700 dark:text-slate-200">{children}</span>
    </div>
  )
}

function StatusPill({ status, className }: { status: PlanRow['status']; className?: string }) {
  const m = STATUS_META[status]
  return <span className={cx('inline-block shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold', m.className, className)}>{m.label}</span>
}
