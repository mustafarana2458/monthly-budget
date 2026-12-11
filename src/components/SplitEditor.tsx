import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import type { CSSProperties } from 'react'
import { bucketAmount, bucketTotal } from '../lib/calc'
import { formatMoney } from '../lib/currency'
import type { Bucket } from '../lib/types'
import { cx } from './ui'

/** One slider per bucket with live amounts and a "must total 100%" indicator. */
export function SplitEditor({
  buckets,
  onChange,
  salary,
  currency,
}: {
  buckets: Bucket[]
  onChange: (b: Bucket[]) => void
  salary: number
  currency: string
}) {
  const total = bucketTotal(buckets)
  return (
    <div className="space-y-4">
      {buckets.map((b) => (
        <div key={b.id}>
          <div className="mb-1 flex items-baseline justify-between text-sm">
            <span className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: b.color }} />
              {b.name}
            </span>
            <span className="tabular-nums text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-slate-900 dark:text-white">{b.percent}%</span> · {formatMoney(bucketAmount(salary, b.percent), currency)}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={b.percent}
            aria-label={`${b.name} percent`}
            onChange={(e) => onChange(buckets.map((x) => (x.id === b.id ? { ...x, percent: Number(e.target.value) } : x)))}
            className="range w-full"
            style={{ '--range-color': b.color, '--range-fill': `${b.percent}%` } as CSSProperties}
          />
        </div>
      ))}
      <div
        className={cx(
          'flex items-center gap-2 rounded-2xl px-4 py-3 text-sm font-medium',
          total === 100
            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
            : 'bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300',
        )}
        role="status"
      >
        {total === 100 ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
        {total === 100
          ? 'Total is 100% — your whole salary has a plan.'
          : total < 100
            ? `Total is ${total}% — assign ${100 - total}% more to reach 100%.`
            : `Total is ${total}% — remove ${total - 100}% to get back to 100%.`}
      </div>
    </div>
  )
}
