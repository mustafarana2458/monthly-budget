import { ChevronLeft, ChevronRight, Download } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AnimatedMoney } from '../components/AnimatedMoney'
import { useToast } from '../components/Toast'
import { Button, Card, cx } from '../components/ui'
import { ProgressBar } from '../components/wealthUi'
import { formatMoney, getCurrency } from '../lib/currency'
import { monthLabel } from '../lib/dates'
import { STATUS_META } from '../lib/plan'
import { categoryYear, reportYears, yearReport, type MonthRow } from '../lib/reports'
import { useApp } from '../store/AppStore'

export function ReportsScreen() {
  const { data } = useApp()
  const toast = useToast()
  const currency = data.settings.currency
  const thisYear = new Date().getFullYear()
  const years = useMemo(() => reportYears(data), [data])
  const [year, setYear] = useState(thisYear)
  const [exporting, setExporting] = useState(false)
  const report = useMemo(() => yearReport(data, year), [data, year])
  const cats = useMemo(() => categoryYear(data, year), [data, year])
  const t = report.totals
  const savingsRate = t.income > 0 ? (t.savings + t.investment) / t.income : 0
  const hasData = report.rows.some((r) => r.income || r.expense || r.savings || r.investment || r.debt)

  const exportXlsx = async () => {
    setExporting(true)
    try {
      const { exportToExcel } = await import('../lib/exportXlsx')
      const name = await exportToExcel(data)
      toast({ message: <>Exported <b>{name}</b></> })
    } catch (err) {
      console.error(err)
      toast({ message: 'Export failed. Please try again.' })
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Reports</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Your year at a glance: plan vs actual, month by month.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={exportXlsx} disabled={exporting}>
            <Download size={16} /> {exporting ? 'Exporting…' : 'Excel'}
          </Button>
          <div className="flex items-center gap-1 rounded-full bg-white p-1 shadow-sm ring-1 ring-slate-900/5 dark:bg-slate-900 dark:ring-white/10">
            <button onClick={() => setYear((y) => y - 1)} disabled={year <= years[0]} className="rounded-full p-1.5 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800" aria-label="Previous year">
              <ChevronLeft size={18} />
            </button>
            <span className="min-w-14 text-center text-sm font-semibold tabular-nums">{year}</span>
            <button onClick={() => setYear((y) => y + 1)} disabled={year >= years[years.length - 1]} className="rounded-full p-1.5 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800" aria-label="Next year">
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Income">
          <AnimatedMoney value={t.income} />
        </Tile>
        <Tile label="Spent">
          <AnimatedMoney value={t.expense} />
        </Tile>
        <Tile label="Net cash flow" sub={`Plan ${formatMoney(t.planNet, currency)}`}>
          <AnimatedMoney value={t.net} signed />
        </Tile>
        <Tile label="Saved + invested" sub={t.income > 0 ? `${Math.round(savingsRate * 100)}% of income` : 'No income yet'}>
          <AnimatedMoney value={t.savings + t.investment} />
        </Tile>
      </div>

      <CashFlowChart rows={report.rows} currency={currency} hasData={hasData} />
      <MonthlyTable rows={report.rows} totals={report.totals} currency={currency} />
      <CategoryYearCard rows={cats} currency={currency} year={year} />
    </div>
  )
}

function Tile({ label, sub, children }: { label: string; sub?: string; children: ReactNode }) {
  return (
    <Card className="!p-4">
      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</p>
      <div className="mt-1 text-xl font-bold tabular-nums text-slate-900 dark:text-white">{children}</div>
      {sub && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{sub}</p>}
    </Card>
  )
}

// ---------- 12-month cash flow: actual net (columns) vs planned net (reference line) ----------

const ACTUAL = 'var(--color-accent-500)'

interface ChartPoint {
  label: string
  month: string
  planNet: number
  net: number | null
  variance: number | null
}

/** Column with a 4px rounded data end and a square baseline, for positive and negative values. */
function NetBar(props: { x?: number; y?: number; width?: number; height?: number; value?: number | [number, number] | null }) {
  const { x = 0, y = 0, width = 0, height = 0 } = props
  const w = Math.min(width, 24)
  const left = x + (width - w) / 2
  const h = Math.abs(height)
  if (h < 0.5 || w <= 0) return null
  const top = height < 0 ? y + height : y
  const r = Math.min(4, h, w / 2)
  const raw = Array.isArray(props.value) ? props.value[1] - props.value[0] : props.value
  const negative = (raw ?? 0) < 0
  // Round the end away from the zero line: top for positive, bottom for negative.
  const d = negative
    ? `M${left},${top} h${w} v${h - r} a${r},${r} 0 0 1 -${r},${r} h-${w - 2 * r} a${r},${r} 0 0 1 -${r},-${r} Z`
    : `M${left},${top + h} v-${h - r} a${r},${r} 0 0 1 ${r},-${r} h${w - 2 * r} a${r},${r} 0 0 1 ${r},${r} v${h - r} Z`
  return <path d={d} fill={ACTUAL} />
}

function CashFlowChart({ rows, currency, hasData }: { rows: MonthRow[]; currency: string; hasData: boolean }) {
  const cur = getCurrency(currency)
  const compact = new Intl.NumberFormat(cur.locale, { notation: 'compact', maximumFractionDigits: 1 })
  const points: ChartPoint[] = rows.map((r) => {
    const shown = r.tracked && r.status !== 'future'
    return { label: monthLabel(r.month, 'short').split(' ')[0], month: r.month, planNet: r.planNet, net: shown ? r.net : null, variance: shown ? r.variance : null }
  })

  return (
    <Card>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="font-bold text-slate-900 dark:text-white">Cash flow</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">Net cash each month: income minus spending, saving, investing and debt.</p>
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: ACTUAL }} /> Actual net
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-4 border-t-[1.5px] border-dashed border-slate-500 dark:border-slate-400" /> Planned net
          </span>
        </div>
      </div>
      {!hasData ? (
        <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">No transactions this year yet — tap + to log your first one.</p>
      ) : (
        <div className="mt-3 h-64">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="currentColor" className="text-slate-200 dark:text-slate-800" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#64748b' }} interval={0} />
              <YAxis tickLine={false} axisLine={false} width={48} tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v: number) => compact.format(v)} />
              <ReferenceLine y={0} stroke="#94a3b8" />
              <Tooltip content={<FlowTooltip currency={currency} />} cursor={{ fill: 'rgba(148,163,184,0.12)' }} />
              <Bar dataKey="net" shape={<NetBar />} isAnimationActive={false} />
              <Line type="linear" dataKey="planNet" stroke="#64748b" strokeWidth={1.5} strokeDasharray="6 4" dot={false} activeDot={false} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  )
}

function FlowTooltip({ active, payload, currency }: { active?: boolean; payload?: { payload: ChartPoint }[]; currency: string }) {
  if (!active || !payload?.length) return null
  const p = payload[0].payload
  return (
    <div className="rounded-xl bg-white px-3 py-2 text-xs shadow-lg ring-1 ring-slate-900/10 dark:bg-slate-800 dark:ring-white/10">
      <p className="mb-1 font-semibold text-slate-900 dark:text-white">{monthLabel(p.month)}</p>
      <p className="flex justify-between gap-4 text-slate-600 dark:text-slate-300">
        <span>Actual net</span>
        <b className="tabular-nums">{p.net === null ? '—' : formatMoney(p.net, currency)}</b>
      </p>
      <p className="flex justify-between gap-4 text-slate-600 dark:text-slate-300">
        <span>Planned net</span>
        <b className="tabular-nums">{formatMoney(p.planNet, currency)}</b>
      </p>
      {p.variance !== null && (
        <p className="flex justify-between gap-4 text-slate-600 dark:text-slate-300">
          <span>Variance</span>
          <b className="tabular-nums">{formatMoney(p.variance, currency, { signed: true })}</b>
        </p>
      )}
    </div>
  )
}

// ---------- Monthly table (the Excel "Monthly Plan") ----------

function MonthlyTable({ rows, totals, currency }: { rows: MonthRow[]; totals: ReturnType<typeof yearReport>['totals']; currency: string }) {
  const m = (n: number) => formatMoney(Math.round(n), currency, { maxDecimals: 0 })
  const th = 'px-3 py-2 text-right font-semibold whitespace-nowrap'
  const td = 'px-3 py-2 text-right tabular-nums whitespace-nowrap'

  return (
    <Card className="!px-0">
      <div className="px-5">
        <h2 className="font-bold text-slate-900 dark:text-white">Monthly plan</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">Closing cash carries over month to month, starting from your opening balance.</p>
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
            <tr>
              <th className="sticky left-0 bg-slate-50 px-3 py-2 pl-5 text-left font-semibold dark:bg-slate-800">Month</th>
              <th className={th}>Income</th>
              <th className={th}>Expense</th>
              <th className={th}>Savings</th>
              <th className={th}>Investment</th>
              <th className={th}>Debt</th>
              <th className={th}>Net cash flow</th>
              <th className={th}>Variance vs plan</th>
              <th className={th}>Closing cash</th>
              <th className={cx(th, 'pr-5')}>Net worth</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((r) => {
              const blank = !r.tracked || r.status === 'future'
              const dash = <span className="text-slate-300 dark:text-slate-600">—</span>
              return (
                <tr key={r.month} className={cx(r.status === 'current' && 'bg-accent-50/60 dark:bg-accent-500/5', blank && 'text-slate-400 dark:text-slate-500')}>
                  <td className={cx('sticky left-0 px-3 py-2 pl-5 font-medium whitespace-nowrap', r.status === 'current' ? 'bg-accent-50 dark:bg-slate-900' : 'bg-white dark:bg-slate-900')}>
                    {monthLabel(r.month, 'short')}
                  </td>
                  <td className={td}>{blank ? dash : m(r.income)}</td>
                  <td className={td}>{blank ? dash : m(r.expense)}</td>
                  <td className={td}>{blank ? dash : m(r.savings)}</td>
                  <td className={td}>{blank ? dash : m(r.investment)}</td>
                  <td className={td}>{blank ? dash : m(r.debt)}</td>
                  <td className={cx(td, 'font-semibold')}>{blank ? dash : m(r.net)}</td>
                  <td className={td}>{blank ? dash : <Variance value={r.variance} currency={currency} />}</td>
                  <td className={td}>{r.closingCash === null || !r.tracked ? dash : m(r.closingCash)}</td>
                  <td className={cx(td, 'pr-5')}>{r.netWorth === null || !r.tracked ? dash : m(r.netWorth)}</td>
                </tr>
              )
            })}
          </tbody>
          <tfoot className="border-t-2 border-slate-200 font-semibold dark:border-slate-700">
            <tr>
              <td className="sticky left-0 bg-white px-3 py-2 pl-5 dark:bg-slate-900">Total</td>
              <td className={td}>{m(totals.income)}</td>
              <td className={td}>{m(totals.expense)}</td>
              <td className={td}>{m(totals.savings)}</td>
              <td className={td}>{m(totals.investment)}</td>
              <td className={td}>{m(totals.debt)}</td>
              <td className={td}>{m(totals.net)}</td>
              <td className={td}>
                <Variance value={totals.variance} currency={currency} />
              </td>
              <td className={td} />
              <td className={cx(td, 'pr-5')} />
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="mt-3 px-5 text-xs text-slate-500 dark:text-slate-400">
        Totals cover tracked months up to today. Past net worth rebuilds cash and savings as of each month end; investments, installments and loan balances use today's values.
      </p>
    </Card>
  )
}

function Variance({ value, currency }: { value: number; currency: string }) {
  const v = Math.round(value)
  return <span className={cx('font-medium', v > 0 ? 'text-emerald-700 dark:text-emerald-400' : v < 0 ? 'text-rose-700 dark:text-rose-400' : '')}>{formatMoney(v, currency, { signed: true, maxDecimals: 0 })}</span>
}

// ---------- Category annual budget vs actual ----------

function CategoryYearCard({ rows, currency, year }: { rows: ReturnType<typeof categoryYear>; currency: string; year: number }) {
  const m = (n: number) => formatMoney(Math.round(n), currency, { maxDecimals: 0 })
  return (
    <Card>
      <h2 className="font-bold text-slate-900 dark:text-white">Categories in {year}</h2>
      <p className="text-xs text-slate-500 dark:text-slate-400">Spending so far vs the budget for the months tracked so far. The annual budget is all 12 monthly limits.</p>
      {rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">No category limits or spending this year yet.</p>
      ) : (
        <ul className="mt-4 space-y-4">
          {rows.map((r) => {
            const pct = r.budget > 0 ? r.actual / r.budget : 0
            const meta = STATUS_META[r.status]
            return (
              <li key={r.category.id}>
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-lg" style={{ background: `${r.category.color}22` }}>
                    {r.category.emoji}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <span className="truncate font-medium text-slate-900 dark:text-white">{r.category.name}</span>
                      <span className="text-sm tabular-nums text-slate-600 dark:text-slate-300">
                        <b className="text-slate-900 dark:text-white">{m(r.actual)}</b>
                        {r.budget > 0 && <> of {m(r.budget)} so far</>}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-3">
                      <ProgressBar pct={Math.min(pct, 1)} color={r.category.color} className="flex-1" />
                      <span className={cx('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold', meta.className)}>{meta.label}</span>
                    </div>
                    {r.annualBudget > 0 && (
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {r.budget > 0 && (r.variance >= 0 ? `${m(r.variance)} under · ` : `${m(-r.variance)} over · `)}
                        Annual budget {m(r.annualBudget)}
                      </p>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}
