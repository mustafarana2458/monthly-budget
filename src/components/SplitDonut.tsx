import { motion } from 'framer-motion'
import { Cell, Pie, PieChart } from 'recharts'
import { bucketTotal } from '../lib/calc'
import type { Bucket } from '../lib/types'
import { AnimatedMoney } from './AnimatedMoney'

/** Donut of the salary split with the salary in the middle. */
export function SplitDonut({ buckets, salary, size = 200 }: { buckets: Bucket[]; salary: number; size?: number }) {
  const slices = buckets.filter((b) => b.percent > 0)
  const total = bucketTotal(buckets)
  const data = total < 100 ? [...slices, { id: '__free', name: 'Unassigned', percent: 100 - total, color: '' }] : slices

  return (
    <div className="relative mx-auto" style={{ width: size, height: size }}>
      <motion.div initial={{ scale: 0.85, rotate: -90, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring', bounce: 0.25, duration: 0.8 }}>
      <PieChart width={size} height={size}>
          <Pie
            data={data}
            dataKey="percent"
            nameKey="name"
            startAngle={90}
            endAngle={-270}
            innerRadius="68%"
            outerRadius="100%"
            paddingAngle={data.length > 1 ? 2 : 0}
            cornerRadius={6}
            stroke="none"
            isAnimationActive={false}
          >
            {data.map((b) => (
              <Cell key={b.id} fill={b.color || 'var(--color-slate-200)'} className={b.color ? '' : 'dark:opacity-20'} />
            ))}
          </Pie>
      </PieChart>
      </motion.div>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Monthly salary</span>
        <AnimatedMoney value={salary} className="text-lg font-bold text-slate-900 dark:text-white" />
      </div>
    </div>
  )
}
