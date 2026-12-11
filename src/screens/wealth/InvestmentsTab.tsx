import { Info } from 'lucide-react'
import { useState } from 'react'
import { AnimatedMoney } from '../../components/AnimatedMoney'
import { Card, Field, Input, MoneyInput, Sheet, cx } from '../../components/ui'
import { EmptyState, FormActions, ItemActions, KV, MethodPicker, NumberInput, SelectInput, TabHeader, useActionWithUndo, useDeleteWithUndo } from '../../components/wealthUi'
import { investmentCalc } from '../../lib/calc'
import { formatMoney, formatNumber } from '../../lib/currency'
import { uid } from '../../lib/id'
import { INVESTMENT_TYPES, type Investment, type InvestmentType, type PaymentMethod } from '../../lib/types'
import { addInvestment, investedViaTransactions } from '../../lib/wealth'
import { useApp } from '../../store/AppStore'

const TYPE_EMOJI: Record<InvestmentType, string> = { Stocks: '📈', 'Mutual Fund': '🏦', ETF: '🧺', Gold: '🪙', Bonds: '📜', Other: '💼' }

export function InvestmentsTab() {
  const { data } = useApp()
  const currency = data.settings.currency
  const [editing, setEditing] = useState<Investment | 'new' | null>(null)
  const del = useDeleteWithUndo('investments')

  const rows = data.investments.map((i) => ({ inv: i, ...investmentCalc(i) })).sort((a, b) => b.currentValue - a.currentValue)
  const value = rows.reduce((s, r) => s + r.currentValue, 0)
  const cost = rows.reduce((s, r) => s + r.totalCost, 0)
  const gain = value - cost
  const ret = cost > 0 ? (gain / cost) * 100 : 0
  const viaTx = investedViaTransactions(data)
  const missing = viaTx - cost

  return (
    <div className="space-y-4">
      <TabHeader title="Investments" subtitle="Your portfolio at today's prices." addLabel="Add holding" onAdd={() => setEditing('new')} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Card className="col-span-2 p-4 lg:col-span-1">
          <p className="text-sm text-slate-500 dark:text-slate-400">Portfolio value</p>
          <AnimatedMoney value={value} className="text-2xl font-bold text-slate-900 dark:text-white" />
        </Card>
        <Card className="p-4">
          <p className="text-sm text-slate-500 dark:text-slate-400">Total cost</p>
          <AnimatedMoney value={cost} className="text-xl font-bold text-slate-900 dark:text-white" />
        </Card>
        <Card className="p-4">
          <p className="text-sm text-slate-500 dark:text-slate-400">Gain / loss</p>
          <p className={cx('text-xl font-bold', gain >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400')}>
            <AnimatedMoney value={gain} signed /> <span className="text-sm font-semibold">({ret >= 0 ? '+' : ''}{ret.toFixed(1)}%)</span>
          </p>
        </Card>
      </div>

      {missing > 1 && (
        <div className="flex items-start gap-3 rounded-2xl bg-sky-50 px-4 py-3 text-sm text-sky-900 ring-1 ring-sky-200 dark:bg-sky-500/10 dark:text-sky-200 dark:ring-sky-500/25">
          <Info size={18} className="mt-0.5 shrink-0" />
          <span>
            You've logged {formatMoney(viaTx, currency)} as Investment transactions but your register's cost is {formatMoney(cost, currency)}. Add the missing{' '}
            {formatMoney(missing, currency)} of holdings here, choosing <b>"Already paid"</b>, so it counts in your net worth.
          </span>
        </div>
      )}

      {rows.length === 0 ? (
        <EmptyState emoji="📈" title="No holdings yet" text="Add stocks, mutual funds, gold or anything you invest in." actionLabel="Add holding" onAction={() => setEditing('new')} />
      ) : (
        <Card className="p-0">
          <div className="hidden grid-cols-[minmax(0,1.6fr)_repeat(5,minmax(0,1fr))_5rem] gap-3 border-b border-slate-100 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-400 md:grid dark:border-slate-800">
            <span>Holding</span>
            <span className="text-right">Units</span>
            <span className="text-right">Buy → Now</span>
            <span className="text-right">Cost</span>
            <span className="text-right">Value</span>
            <span className="text-right">Gain / loss</span>
            <span />
          </div>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map(({ inv, totalCost, currentValue, gainLoss, returnPct }) => (
              <li key={inv.id} className="px-5 py-3 md:grid md:grid-cols-[minmax(0,1.6fr)_repeat(5,minmax(0,1fr))_5rem] md:items-center md:gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-xl dark:bg-violet-500/10">{TYPE_EMOJI[inv.type]}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-slate-900 dark:text-white">{inv.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{inv.type}</p>
                  </div>
                  <div className="md:hidden">
                    <ItemActions onEdit={() => setEditing(inv)} onDelete={() => del(inv.id, inv.name)} name={inv.name} />
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-3 text-sm md:contents">
                  <KV label="Units" className="md:text-right md:[&>p:first-child]:hidden">{formatNumber(inv.units, data.settings.currency, 4)}</KV>
                  <KV label="Buy → Now" className="md:text-right md:[&>p:first-child]:hidden">
                    <span className="text-xs font-medium text-slate-500">{formatNumber(inv.buyPrice, currency)} →</span> {formatNumber(inv.currentPrice, currency)}
                  </KV>
                  <KV label="Cost" className="md:text-right md:[&>p:first-child]:hidden">{formatMoney(totalCost, currency, { maxDecimals: 0 })}</KV>
                  <KV label="Value" className="md:text-right md:[&>p:first-child]:hidden">{formatMoney(currentValue, currency, { maxDecimals: 0 })}</KV>
                  <KV label="Gain / loss" className="md:text-right md:[&>p:first-child]:hidden">
                    <span className={gainLoss >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                      {formatMoney(Math.round(gainLoss), currency, { signed: true })} <span className="text-xs">({returnPct >= 0 ? '+' : ''}{returnPct.toFixed(1)}%)</span>
                    </span>
                  </KV>
                </div>
                <div className="hidden justify-end md:flex">
                  <ItemActions onEdit={() => setEditing(inv)} onDelete={() => del(inv.id, inv.name)} name={inv.name} />
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <p className="text-xs text-slate-400 dark:text-slate-500">
        Net worth counts this register at current value. An "Investment" transaction only records cash leaving to buy, so invested money is never counted twice. To update prices, edit a holding.
      </p>

      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add holding' : 'Edit holding'}>
        {editing && <InvestmentForm key={editing === 'new' ? 'new' : editing.id} inv={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      </Sheet>
    </div>
  )
}

function InvestmentForm({ inv, onDone }: { inv: Investment | null; onDone: () => void }) {
  const { data, saveItem } = useApp()
  const act = useActionWithUndo()
  const currency = data.settings.currency
  const [type, setType] = useState<InvestmentType>(inv?.type ?? 'Stocks')
  const [name, setName] = useState(inv?.name ?? '')
  const [units, setUnits] = useState(inv?.units ?? 0)
  const [buyPrice, setBuyPrice] = useState(inv?.buyPrice ?? 0)
  const [fees, setFees] = useState(inv?.fees ?? 0)
  const [currentPrice, setCurrentPrice] = useState(inv?.currentPrice ?? 0)
  const [paidNow, setPaidNow] = useState(true)
  const [method, setMethod] = useState<PaymentMethod>('Bank')

  const draft: Investment = { id: inv?.id ?? uid(), type, name: name.trim(), units, buyPrice, fees, currentPrice: currentPrice || buyPrice }
  const calc = investmentCalc(draft)
  const valid = draft.name.length > 0 && units > 0 && buyPrice >= 0

  const submit = () => {
    if (!valid) return
    if (inv) saveItem('investments', draft)
    else
      act(
        'investments',
        (d) => addInvestment(d, draft, paidNow, method),
        <>
          Added <b>{draft.name}</b>
          {paidNow ? ` · ${formatMoney(calc.totalCost, currency)} logged as Investment` : ''}
        </>,
      )
    onDone()
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Type">
          <SelectInput value={type} onChange={setType} options={INVESTMENT_TYPES.map((t) => ({ value: t, label: `${TYPE_EMOJI[t]} ${t}` }))} />
        </Field>
        <Field label="Name / symbol">
          <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="e.g. MEBL" />
        </Field>
        <Field label="Units">
          <NumberInput value={units} onChange={setUnits} aria-label="Units" />
        </Field>
        <Field label="Buy price (per unit)">
          <MoneyInput value={buyPrice} onChange={setBuyPrice} currency={currency} />
        </Field>
        <Field label="Fees">
          <MoneyInput value={fees} onChange={setFees} currency={currency} />
        </Field>
        <Field label="Current price" hint={currentPrice ? undefined : 'Defaults to buy price'}>
          <MoneyInput value={currentPrice} onChange={setCurrentPrice} currency={currency} />
        </Field>
      </div>

      <div className="grid grid-cols-3 gap-2 rounded-2xl bg-slate-50 p-3 text-sm dark:bg-slate-800/60">
        <KV label="Total cost">{formatMoney(calc.totalCost, currency, { maxDecimals: 0 })}</KV>
        <KV label="Value">{formatMoney(calc.currentValue, currency, { maxDecimals: 0 })}</KV>
        <KV label="Return">
          <span className={calc.gainLoss >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
            {calc.returnPct >= 0 ? '+' : ''}
            {calc.returnPct.toFixed(1)}%
          </span>
        </KV>
      </div>

      {!inv && (
        <>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="How was it paid">
            {[
              { v: true, t: 'Paid from my cash now', h: 'Logs an Investment transaction for the total cost' },
              { v: false, t: 'Already paid', h: 'Bought before, or already logged' },
            ].map((o) => (
              <button
                key={String(o.v)}
                type="button"
                role="radio"
                aria-checked={paidNow === o.v}
                onClick={() => setPaidNow(o.v)}
                className={cx(
                  'rounded-2xl p-3 text-left ring-2 transition',
                  paidNow === o.v ? 'bg-emerald-50 ring-emerald-500 dark:bg-emerald-500/10' : 'bg-slate-100 ring-transparent dark:bg-slate-800',
                )}
              >
                <span className="block text-sm font-semibold text-slate-900 dark:text-white">{o.t}</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">{o.h}</span>
              </button>
            ))}
          </div>
          {paidNow && <MethodPicker value={method} onChange={setMethod} />}
        </>
      )}

      <FormActions onCancel={onDone} submitLabel={inv ? 'Save holding' : 'Add holding'} disabled={!valid} />
    </form>
  )
}
