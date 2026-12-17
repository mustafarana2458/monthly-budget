import { AnimatePresence, motion } from 'framer-motion'
import { ArrowDownLeft, CalendarClock, ChevronLeft, ChevronRight, Flame, Landmark, PiggyBank, Plus, ShoppingBag } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Area, CartesianGrid, Cell, ComposedChart, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AnimatedMoney } from '../components/AnimatedMoney'
import { MonthEndCard } from '../components/MonthEndCard'
import { useToast } from '../components/Toast'
import { RemindersCard } from '../reminders/ui'
import { useQuickAdd } from '../components/QuickAdd'
import { Button, Card, cx } from '../components/ui'
import { netWorth } from '../lib/calc'
import { celebrate } from '../lib/confetti'
import { hasMonthEnd, pendingCelebration, previousMonth } from '../lib/monthEnd'
import { formatMoney, getCurrency } from '../lib/currency'
import { addMonths, greeting, monthKey, monthLabel, parseISODate } from '../lib/dates'
import { dueLabel, expenseStreak, monthSummary, smartAlerts, upcomingItems, type Alert, type CategorySpend, type MonthSummary } from '../lib/month'
import { useApp } from '../store/AppStore'

/** Green → amber → red as the budget gets used. */
const USAGE_STOPS: [number, [number, number, number]][] = [
  [0, [16, 185, 129]], // emerald-500
  [0.6, [34, 197, 94]], // green-500
  [0.85, [245, 158, 11]], // amber-500
  [1, [225, 29, 72]], // rose-600
]
function usageColor(pct: number): string {
  const p = Math.min(Math.max(pct, 0), 1)
  for (let i = 1; i < USAGE_STOPS.length; i++) {
    const [p1, c1] = USAGE_STOPS[i]
    const [p0, c0] = USAGE_STOPS[i - 1]
    if (p <= p1) {
      const t = (p - p0) / (p1 - p0)
      return `rgb(${c0.map((v, k) => Math.round(v + (c1[k] - v) * t)).join(' ')})`
    }
  }
  return 'rgb(225 29 72)'
}

export function HomeScreen() {
  const { data } = useApp()
  const navigate = useNavigate()
  const [month, setMonth] = useState(() => monthKey(new Date()))
  const [dir, setDir] = useState(0)
  const currentMonth = monthKey(new Date())

  const s = useMemo(() => monthSummary(data, month), [data, month])
  const upcoming = useMemo(() => upcomingItems(data, 7), [data])
  const alerts = useMemo(() => smartAlerts(data, s, upcoming), [data, s, upcoming])
  const nw = useMemo(() => netWorth(data), [data])
  const streak = useMemo(() => expenseStreak(data), [data])
  useMonthEndCelebration()

  // Wrap-up card: for a finished month you're looking at, or for last month during the first week.
  const wrapMonth =
    s.status === 'past' ? (hasMonthEnd(data, month) ? month : null) : s.status === 'current' && new Date().getDate() <= 7 && hasMonthEnd(data, previousMonth()) ? previousMonth() : null

  const shift = (delta: number) => {
    setDir(delta)
    setMonth((m) => monthKey(addMonths(`${m}-01`, delta)))
  }
  const openCategory = (id: string) => navigate(`/transactions?month=${month}&cat=${id}`)

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            {greeting()}, {data.settings.name || 'there'} 👋
          </h1>
          {streak >= 2 ? (
            <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-orange-100 px-3 py-1 text-sm font-semibold text-orange-700 dark:bg-orange-500/15 dark:text-orange-300">
              <Flame size={15} /> You've logged expenses {streak} days in a row 🔥
            </p>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">Here's how your month is going.</p>
          )}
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
            <button
              onClick={() => {
                setDir(month < currentMonth ? 1 : -1)
                setMonth(currentMonth)
              }}
              className="rounded-full bg-accent-600 px-3 py-1.5 text-xs font-semibold text-on-accent"
            >
              Today
            </button>
          )}
        </div>
      </header>

      <AnimatePresence mode="wait" initial={false} custom={dir}>
        <motion.div
          key={month}
          custom={dir}
          initial={{ opacity: 0, x: dir * 40 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: dir * -40 }}
          transition={{ duration: 0.2 }}
          className="space-y-4"
        >
          {/* Swipe left/right on the hero to change month */}
          <motion.div
            onPanEnd={(_, info) => {
              if (Math.abs(info.offset.x) > 70 && Math.abs(info.offset.x) > Math.abs(info.offset.y)) shift(info.offset.x < 0 ? 1 : -1)
            }}
            style={{ touchAction: 'pan-y' }}
          >
            <HeroCard s={s} />
          </motion.div>

          {wrapMonth && <MonthEndCard month={wrapMonth} />}

          {alerts.length > 0 && <AlertStrip alerts={alerts} />}

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Income" value={s.income} icon={<ArrowDownLeft size={18} />} tone="bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" />
            <StatCard label="Spent" value={s.spent} icon={<ShoppingBag size={18} />} tone="bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300" />
            <StatCard label="Saved + Invested" value={s.saved + s.invested} icon={<PiggyBank size={18} />} tone="bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300" />
            <StatCard
              label="Net worth"
              value={nw.total}
              icon={<Landmark size={18} />}
              tone="bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300"
              hint="Today, all accounts"
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <SpendingDonut s={s} onSelect={openCategory} />
            <CategoryBars items={s.byCategory} onSelect={openCategory} />
          </div>

          <DailyChart s={s} />

          <div className="grid gap-4 lg:grid-cols-2">
            <RemindersCard />
            <UpcomingCard />
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

// ---------- Month-end celebration ----------

/** Once per month: confetti + a toast if last month ended under budget. */
function useMonthEndCelebration() {
  const { data, update } = useApp()
  const toast = useToast()
  const done = useRef(false)
  useEffect(() => {
    if (done.current) return
    const pending = pendingCelebration(data)
    if (!pending) return
    done.current = true
    update((d) => ({ ...d, meta: { ...d.meta, monthEndChecked: pending.month } }))
    const st = pending.stats
    if (!st) return
    // No cleanup: marking the month as checked re-runs this effect, which must not cancel the burst.
    window.setTimeout(() => {
      celebrate()
      toast({
        message: (
          <>
            🎉 {monthLabel(st.month).split(' ')[0]} ended <b>{formatMoney(Math.round(st.under), data.settings.currency, { maxDecimals: 0 })}</b> under budget!
          </>
        ),
        duration: 7000,
      })
    }, 600)
  }, [data, update, toast])
}

// ---------- Hero: left to spend ----------

function ProgressRing({ pct, size = 168, stroke = 14, children }: { pct: number; size?: number; stroke?: number; children: ReactNode }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const shown = Math.min(Math.max(pct, 0), 1)
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-slate-100 dark:stroke-slate-800" />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c, stroke: usageColor(0) }}
          animate={{ strokeDashoffset: c * (1 - shown), stroke: usageColor(pct) }}
          transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  )
}

function HeroCard({ s }: { s: MonthSummary }) {
  const { currency, monthlySalary } = useApp().data.settings
  const over = s.left < 0
  const label = s.status === 'past' ? (over ? 'Went over budget by' : 'Left unspent') : over ? 'Over budget by' : 'Left to spend this month'

  return (
    <Card className="flex flex-col items-center gap-6 p-6 sm:flex-row sm:items-center sm:gap-8">
      <ProgressRing pct={s.usedPct}>
        <span className="text-3xl font-bold tabular-nums" style={{ color: usageColor(s.usedPct) }}>
          {Math.round(s.usedPct * 100)}%
        </span>
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">of budget used</span>
      </ProgressRing>

      <div className="w-full min-w-0 flex-1 text-center sm:text-left">
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{label}</p>
        <AnimatedMoney value={Math.abs(s.left)} className={cx('mt-1 block text-4xl font-extrabold tracking-tight sm:text-5xl', over ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white')} />
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          <AnimatedMoney value={s.spent} className="font-semibold text-slate-700 dark:text-slate-200" /> spent of{' '}
          <AnimatedMoney value={s.budget} className="font-semibold text-slate-700 dark:text-slate-200" /> budget
        </p>

        {s.status !== 'past' && (
          <div className="mt-4 inline-flex items-center gap-3 rounded-2xl bg-accent-50 px-4 py-3 text-left dark:bg-accent-500/10">
            <span className="text-2xl">🛡️</span>
            <div>
              <p className="text-xs font-medium text-accent-700 dark:text-accent-300">Safe to spend per day</p>
              <p className="text-lg font-bold text-accent-800 dark:text-accent-200">
                <AnimatedMoney value={Math.floor(s.safePerDay)} />
                <span className="ml-1.5 text-xs font-medium text-accent-700/80 dark:text-accent-300/80">
                  · {s.daysLeft} {s.daysLeft === 1 ? 'day' : 'days'} left
                </span>
              </p>
            </div>
          </div>
        )}

        <p className="mt-3 text-xs text-slate-400 dark:text-slate-500">
          {s.budgetSource === 'limits'
            ? 'Budget = the sum of your category limits.'
            : s.budgetSource === 'split'
              ? `Budget = Needs + Wants share of your ${formatMoney(monthlySalary, currency)} salary. Set category limits for finer control.`
              : 'No budget yet: add your salary in Settings.'}
        </p>
      </div>
    </Card>
  )
}

// ---------- Alerts ----------

const ALERT_TONE: Record<Alert['tone'], string> = {
  bad: 'bg-rose-50 text-rose-800 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-200 dark:ring-rose-500/25',
  warn: 'bg-amber-50 text-amber-900 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-200 dark:ring-amber-500/25',
  good: 'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-200 dark:ring-emerald-500/25',
  info: 'bg-sky-50 text-sky-800 ring-sky-200 dark:bg-sky-500/10 dark:text-sky-200 dark:ring-sky-500/25',
}

function AlertStrip({ alerts }: { alerts: Alert[] }) {
  return (
    <div className="no-scrollbar -mx-4 flex snap-x gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0" role="list" aria-label="Alerts">
      {alerts.map((a, i) => (
        <motion.div
          key={a.id}
          role="listitem"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.05 }}
          className={cx('flex shrink-0 snap-start items-center gap-2 rounded-2xl px-3.5 py-2.5 text-sm font-medium ring-1', ALERT_TONE[a.tone])}
        >
          <span className="text-base">{a.emoji}</span>
          {a.text}
        </motion.div>
      ))}
    </div>
  )
}

// ---------- Stat cards ----------

function StatCard({ label, value, icon, tone, hint }: { label: string; value: number; icon: ReactNode; tone: string; hint?: string }) {
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2">
        <span className={cx('flex h-8 w-8 items-center justify-center rounded-xl', tone)}>{icon}</span>
        <span className="text-sm font-medium text-slate-500 dark:text-slate-400">{label}</span>
      </div>
      <AnimatedMoney value={value} className="mt-2 block truncate text-xl font-bold text-slate-900 sm:text-2xl dark:text-white" />
      {hint && <p className="text-xs text-slate-400 dark:text-slate-500">{hint}</p>}
    </Card>
  )
}

// ---------- Donut: spending by category ----------

function EmptyHint({ text }: { text: string }) {
  const { openQuickAdd } = useQuickAdd()
  return (
    <div className="flex flex-col items-center justify-center py-10 text-center">
      <span className="text-4xl">🧾</span>
      <p className="mt-3 max-w-xs text-sm text-slate-500 dark:text-slate-400">{text}</p>
      <Button className="mt-4" onClick={() => openQuickAdd()}>
        <Plus size={16} /> Add expense
      </Button>
    </div>
  )
}

function SpendingDonut({ s, onSelect }: { s: MonthSummary; onSelect: (id: string) => void }) {
  const currency = useApp().data.settings.currency
  const slices = s.byCategory.filter((c) => c.spent > 0).sort((a, b) => b.spent - a.spent)
  const [active, setActive] = useState<string | null>(null)
  const focus = slices.find((x) => x.category.id === active)

  return (
    <Card>
      <h2 className="font-bold text-slate-900 dark:text-white">Spending by category</h2>
      {slices.length === 0 ? (
        <EmptyHint text="No expenses yet — tap + to add your first one" />
      ) : (
        <div className="mt-2 flex flex-col items-center gap-4 sm:flex-row lg:flex-col 2xl:flex-row">
          <motion.div
            className="relative h-52 w-52 shrink-0"
            initial={{ scale: 0.85, rotate: -90, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, opacity: 1 }}
            transition={{ type: 'spring', bounce: 0.25, duration: 0.8 }}
          >
            <PieChart width={208} height={208}>
              <Pie
                data={slices.map((x) => ({ name: x.category.name, value: x.spent, id: x.category.id }))}
                dataKey="value"
                innerRadius={64}
                outerRadius={100}
                startAngle={90}
                endAngle={-270}
                paddingAngle={slices.length > 1 ? 2 : 0}
                cornerRadius={5}
                stroke="none"
                isAnimationActive={false}
              >
                {slices.map((x) => (
                  <Cell
                    key={x.category.id}
                    fill={x.category.color}
                    cursor="pointer"
                    opacity={active && active !== x.category.id ? 0.35 : 1}
                    onMouseEnter={() => setActive(x.category.id)}
                    onMouseLeave={() => setActive(null)}
                    onClick={() => onSelect(x.category.id)}
                  />
                ))}
              </Pie>
            </PieChart>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-xs text-slate-500 dark:text-slate-400">{focus ? `${focus.category.emoji} ${focus.category.name}` : 'Total spent'}</span>
              <AnimatedMoney value={focus ? focus.spent : s.spent} className="text-lg font-bold text-slate-900 dark:text-white" />
            </div>
          </motion.div>
          <ul className="w-full space-y-1">
            {slices.slice(0, 6).map((x) => (
              <li key={x.category.id}>
                <button
                  onClick={() => onSelect(x.category.id)}
                  onMouseEnter={() => setActive(x.category.id)}
                  onMouseLeave={() => setActive(null)}
                  className="flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: x.category.color }} />
                  <span className="min-w-0 flex-1 truncate">
                    {x.category.emoji} {x.category.name}
                  </span>
                  <span className="text-xs text-slate-400">{Math.round((x.spent / s.spent) * 100)}%</span>
                  <span className="font-semibold tabular-nums">{formatMoney(x.spent, currency)}</span>
                </button>
              </li>
            ))}
            {slices.length > 6 && <li className="px-2 text-xs text-slate-400">+ {slices.length - 6} more</li>}
          </ul>
        </div>
      )}
      {slices.length > 0 && <p className="mt-3 text-xs text-slate-400">Tap a slice to see its transactions.</p>}
    </Card>
  )
}

// ---------- Category bars: spent vs limit ----------

function CategoryBars({ items, onSelect }: { items: CategorySpend[]; onSelect: (id: string) => void }) {
  const currency = useApp().data.settings.currency
  const rows = items
    .filter((c) => c.spent > 0 || c.limit > 0)
    .sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1) || b.spent - a.spent)
  const maxSpent = Math.max(1, ...rows.map((r) => r.spent))

  return (
    <Card>
      <h2 className="font-bold text-slate-900 dark:text-white">Category limits</h2>
      {rows.length === 0 ? (
        <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">Set monthly limits on your categories (Settings → Categories) to track them here.</p>
      ) : (
        <ul className="mt-3 space-y-3 lg:max-h-[22rem] lg:overflow-y-auto lg:pr-1">
          {rows.map((r) => {
            const pct = r.pct ?? r.spent / maxSpent
            const color = r.pct === null ? r.category.color : r.pct > 1 ? '#e11d48' : r.pct >= 0.8 ? '#f59e0b' : r.category.color
            return (
              <li key={r.category.id}>
                <button onClick={() => onSelect(r.category.id)} className="w-full rounded-xl text-left">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                      {r.category.emoji} {r.category.name}
                    </span>
                    <span className="shrink-0 tabular-nums text-slate-500 dark:text-slate-400">
                      <span className={cx('font-semibold', r.pct !== null && r.pct > 1 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white')}>{formatMoney(r.spent, currency)}</span>
                      {r.limit > 0 ? ` / ${formatMoney(r.limit, currency)}` : ' · no limit'}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <motion.div
                      className="h-full rounded-full"
                      style={{ background: color, opacity: r.pct === null ? 0.45 : 1 }}
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.min(pct, 1) * 100}%` }}
                      transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
                    />
                  </div>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

// ---------- Daily spending vs ideal pace ----------

function DailyChart({ s }: { s: MonthSummary }) {
  const currency = useApp().data.settings.currency
  const cur = getCurrency(currency)
  const compact = new Intl.NumberFormat(cur.locale, { notation: 'compact', maximumFractionDigits: 1 })
  const hasData = s.spent > 0 || s.budget > 0

  return (
    <Card>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-bold text-slate-900 dark:text-white">Spending pace</h2>
        <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-accent-500" /> Actual (cumulative)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 border-t-2 border-dashed border-slate-400" /> Ideal pace
          </span>
        </div>
      </div>
      {!hasData ? (
        <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">Add your salary and some expenses to see your pace.</p>
      ) : (
        <div className="mt-3 h-56 sm:h-64">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={s.daily} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id="paceFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--color-accent-500)" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="var(--color-accent-500)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-slate-200 dark:stroke-slate-800" />
              <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#94a3b8' }} interval="preserveStartEnd" minTickGap={16} />
              <YAxis tickLine={false} axisLine={false} width={44} tick={{ fontSize: 11, fill: '#94a3b8' }} tickFormatter={(v: number) => compact.format(v)} />
              <Tooltip content={<PaceTooltip month={s.month} currency={currency} />} cursor={{ stroke: '#94a3b8', strokeDasharray: '3 3' }} />
              <Area type="monotone" dataKey="actual" stroke="var(--color-accent-500)" strokeWidth={2.5} fill="url(#paceFill)" connectNulls={false} isAnimationActive={false} dot={false} activeDot={{ r: 4 }} />
              <Line type="linear" dataKey="ideal" stroke="#94a3b8" strokeWidth={2} strokeDasharray="6 5" dot={false} isAnimationActive={false} activeDot={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  )
}

interface PaceTooltipProps {
  active?: boolean
  payload?: { payload: { day: number; spent: number; actual: number | null; ideal: number } }[]
  month: string
  currency: string
}

function PaceTooltip({ active, payload, month, currency }: PaceTooltipProps) {
  if (!active || !payload?.length) return null
  const p = payload[0].payload
  const date = parseISODate(`${month}-${String(p.day).padStart(2, '0')}`).toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' })
  return (
    <div className="rounded-xl bg-white px-3 py-2 text-xs shadow-lg ring-1 ring-slate-900/5 dark:bg-slate-800 dark:ring-white/10">
      <p className="font-semibold text-slate-900 dark:text-white">{date}</p>
      {p.actual !== null && (
        <>
          <p className="text-slate-500 dark:text-slate-400">Spent that day: {formatMoney(p.spent, currency)}</p>
          <p className="text-accent-600 dark:text-accent-400">Total so far: {formatMoney(p.actual, currency)}</p>
        </>
      )}
      <p className="text-slate-500 dark:text-slate-400">Ideal by then: {formatMoney(Math.round(p.ideal), currency)}</p>
    </div>
  )
}

// ---------- Upcoming ----------

function UpcomingCard() {
  const { data } = useApp()
  const items = upcomingItems(data, 7)
  return (
    <Card>
      <div className="flex items-center gap-2">
        <CalendarClock size={18} className="text-slate-400" />
        <h2 className="font-bold text-slate-900 dark:text-white">Coming up in the next 7 days</h2>
      </div>
      {items.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">Nothing due this week 🎉 Bills, installments and committee payments will show up here.</p>
      ) : (
        <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
          {items.map((u) => (
            <li key={u.id} className="flex items-center gap-3 py-2.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-xl dark:bg-slate-800">{u.emoji}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-slate-900 dark:text-white">{u.title}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{u.subtitle}</p>
              </div>
              <div className="text-right">
                <p className={cx('font-semibold tabular-nums', u.direction === 'in' ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-900 dark:text-white')}>
                  {formatMoney(u.direction === 'in' ? u.amount : -u.amount, data.settings.currency, { signed: true, maxDecimals: 0 })}
                </p>
                <p className={cx('text-xs font-medium', u.daysUntil < 0 ? 'text-rose-600 dark:text-rose-400' : u.daysUntil <= 2 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400')}>
                  {dueLabel(u.daysUntil)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
