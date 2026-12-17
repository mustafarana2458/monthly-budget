import { useSearchParams } from 'react-router-dom'
import { AnimatedMoney } from '../components/AnimatedMoney'
import { Card, cx } from '../components/ui'
import { netWorth } from '../lib/calc'
import { formatMoney } from '../lib/currency'
import { useApp } from '../store/AppStore'
import { CommitteesTab } from './wealth/CommitteesTab'
import { GoalsTab } from './wealth/GoalsTab'
import { InstallmentsTab } from './wealth/InstallmentsTab'
import { InsuranceTab } from './wealth/InsuranceTab'
import { InvestmentsTab } from './wealth/InvestmentsTab'
import { LoansTab } from './wealth/LoansTab'
import { RecurringTab } from './wealth/RecurringTab'

const TABS = [
  { id: 'goals', label: 'Savings Goals', emoji: '🎯', el: GoalsTab },
  { id: 'investments', label: 'Investments', emoji: '📈', el: InvestmentsTab },
  { id: 'loans', label: 'Loans', emoji: '🤝', el: LoansTab },
  { id: 'installments', label: 'Installments', emoji: '🧾', el: InstallmentsTab },
  { id: 'committees', label: 'Committees', emoji: '👥', el: CommitteesTab },
  { id: 'insurance', label: 'Insurance', emoji: '🛡️', el: InsuranceTab },
  { id: 'recurring', label: 'Recurring', emoji: '🔁', el: RecurringTab },
] as const

export function WealthScreen() {
  const [params, setParams] = useSearchParams()
  const active = TABS.find((t) => t.id === params.get('tab')) ?? TABS[0]
  const Tab = active.el

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Goals & Wealth</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Everything you own, owe and are working towards.</p>
      </header>

      <NetWorthCard />

      <nav className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0" role="tablist" aria-label="Goals and wealth sections">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={active.id === t.id}
            onClick={() => setParams({ tab: t.id }, { replace: true })}
            className={cx(
              'shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition',
              active.id === t.id
                ? 'bg-accent-600 text-on-accent shadow-sm shadow-accent-600/20'
                : 'bg-white text-slate-600 ring-1 ring-slate-900/5 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:ring-white/10 dark:hover:bg-slate-800',
            )}
          >
            {t.emoji} {t.label}
          </button>
        ))}
      </nav>

      <div role="tabpanel" key={active.id}>
        <Tab />
      </div>
    </div>
  )
}

function NetWorthCard() {
  const { data } = useApp()
  const nw = netWorth(data)
  const cur = data.settings.currency
  const parts = [
    { label: 'Cash', value: nw.cash, sign: 1 },
    { label: 'Savings', value: nw.savings, sign: 1 },
    { label: 'Investments', value: nw.investments, sign: 1 },
    { label: 'Assets', value: nw.assets, sign: 1 },
    { label: 'Loans given', value: nw.loansGiven, sign: 1 },
    { label: 'Loans taken', value: nw.loansTaken, sign: -1 },
    { label: 'Installments left', value: nw.installments, sign: -1 },
    { label: 'Committee dues', value: nw.committeeDues, sign: -1 },
  ].filter((p) => p.value !== 0 || p.label === 'Cash')

  return (
    <Card className="bg-gradient-to-br from-violet-600 to-indigo-700 text-white ring-0 dark:from-violet-700 dark:to-indigo-900">
      <p className="text-sm font-medium text-violet-100">Net worth</p>
      <AnimatedMoney value={Math.round(nw.total)} className="mt-1 block text-4xl font-extrabold tracking-tight" />
      <div className="mt-4 flex flex-wrap gap-2">
        {parts.map((p) => (
          <span key={p.label} className="rounded-full bg-white/15 px-3 py-1 text-xs font-medium">
            {p.label} <b className="tabular-nums">{formatMoney(Math.round(p.sign * p.value), cur)}</b>
          </span>
        ))}
      </div>
    </Card>
  )
}
