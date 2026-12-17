import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, PartyPopper, Wallet } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { SplitDonut } from '../components/SplitDonut'
import { SplitEditor } from '../components/SplitEditor'
import { Button, Field, Input, MoneyInput, cx } from '../components/ui'
import { bucketAmount, bucketTotal } from '../lib/calc'
import { CURRENCIES, formatMoney } from '../lib/currency'
import { DEFAULT_BUCKETS, SPLIT_PRESETS, type SplitPreset } from '../lib/defaults'
import type { Bucket } from '../lib/types'
import { celebrate } from '../lib/confetti'
import { buildDemoData } from '../lib/demo'
import { useAuth } from '../account/AuthProvider'
import { useApp } from '../store/AppStore'

const STEPS = ['About you', 'Your money', 'Salary split'] as const

function applyPreset(p: SplitPreset): Bucket[] {
  return DEFAULT_BUCKETS.map((b) => ({ ...b, percent: p.percents[b.id] ?? 0 }))
}

export function Onboarding() {
  const { data, completeOnboarding, replaceData } = useApp()
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState(1)
  const { user } = useAuth()
  const [name, setName] = useState(data.settings.name || user?.name || '')
  const [currency, setCurrency] = useState(data.settings.currency)
  const [salary, setSalary] = useState(data.settings.monthlySalary)
  const [opening, setOpening] = useState(data.settings.openingBalance)
  const [presetId, setPresetId] = useState<SplitPreset['id']>('50-30-20')
  const [buckets, setBuckets] = useState<Bucket[]>(() => applyPreset(SPLIT_PRESETS[0]))
  const [done, setDone] = useState(false)

  useEffect(() => {
    if (done) celebrate()
  }, [done])

  const canNext = step === 0 ? name.trim().length > 0 : step === 1 ? salary > 0 : bucketTotal(buckets) === 100

  const go = (delta: number) => {
    setDir(delta)
    if (step + delta >= STEPS.length) setDone(true)
    else setStep(step + delta)
  }

  if (done) {
    return (
      <Shell>
        <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="text-center">
          <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-3xl bg-accent-100 text-accent-600 dark:bg-accent-500/15 dark:text-accent-400">
            <PartyPopper size={40} />
          </div>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white">You're all set, {name.trim()}!</h1>
          <p className="mx-auto mt-3 max-w-sm text-slate-600 dark:text-slate-300">
            Your {formatMoney(salary, currency)} salary now has a plan. Next, log what you spend and Paisa shows how you're doing.
          </p>
          <div className="mx-auto mt-6 grid max-w-sm grid-cols-2 gap-2 text-left text-sm">
            {buckets
              .filter((b) => b.percent > 0)
              .map((b) => (
                <div key={b.id} className="rounded-2xl bg-slate-100 px-3 py-2 dark:bg-slate-800">
                  <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                    <span className="h-2 w-2 rounded-full" style={{ background: b.color }} />
                    {b.name} · {b.percent}%
                  </div>
                  <div className="font-semibold tabular-nums text-slate-900 dark:text-white">{formatMoney(bucketAmount(salary, b.percent), currency)}</div>
                </div>
              ))}
          </div>
          <Button
            className="mt-8 w-full max-w-sm py-3.5 text-base"
            onClick={() => completeOnboarding({ name, currency, monthlySalary: salary, openingBalance: opening, buckets })}
          >
            Go to my dashboard <ArrowRight size={18} />
          </Button>
        </motion.div>
      </Shell>
    )
  }

  return (
    <Shell>
      <div className="mb-8 flex items-center gap-2">
        {STEPS.map((s, i) => (
          <div key={s} className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <motion.div className="h-full bg-accent-500" initial={false} animate={{ width: i <= step ? '100%' : '0%' }} transition={{ duration: 0.4 }} />
          </div>
        ))}
      </div>
      <p className="text-sm font-semibold text-accent-600 dark:text-accent-400">
        Step {step + 1} of {STEPS.length} · {STEPS[step]}
      </p>

      <AnimatePresence mode="wait" custom={dir}>
        <motion.div
          key={step}
          custom={dir}
          initial={{ x: dir * 40, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: dir * -40, opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="mt-2"
        >
          {step === 0 && (
            <div className="space-y-6">
              <div>
                <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Welcome to Paisa 👋</h1>
                <p className="mt-2 text-slate-600 dark:text-slate-300">Plan your salary, track your spending, and see how you're doing — all in a few taps.</p>
              </div>
              <Field label="What should we call you?">
                <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" maxLength={40} />
              </Field>
              <div>
                <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Currency</span>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {CURRENCIES.map((c) => (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => setCurrency(c.code)}
                      className={cx(
                        'rounded-2xl px-3 py-3 text-left ring-2 transition',
                        currency === c.code
                          ? 'bg-accent-50 ring-accent-500 dark:bg-accent-500/10'
                          : 'bg-slate-100 ring-transparent hover:ring-slate-300 dark:bg-slate-800 dark:hover:ring-slate-600',
                      )}
                    >
                      <div className="text-lg font-bold text-accent-600 dark:text-accent-400">{c.symbol}</div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">{c.code}</div>
                      <div className="truncate text-xs text-slate-500 dark:text-slate-400">{c.name}</div>
                    </button>
                  ))}
                </div>
              </div>
              <p className="text-center text-sm text-slate-500 dark:text-slate-400">
                Just looking?{' '}
                <button type="button" onClick={() => replaceData(buildDemoData(data))} className="font-semibold text-accent-600 underline-offset-2 hover:underline dark:text-accent-400">
                  Explore with demo data
                </button>
              </p>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-6">
              <div>
                <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Your money</h1>
                <p className="mt-2 text-slate-600 dark:text-slate-300">Your take-home salary is the starting point for your plan.</p>
              </div>
              <Field label="Monthly salary (take-home)">
                <MoneyInput big autoFocus value={salary} onChange={setSalary} currency={currency} />
              </Field>
              <Field label="Cash you have right now" hint="Your opening balance across cash, bank and wallets. You can change it later.">
                <MoneyInput value={opening} onChange={setOpening} currency={currency} />
              </Field>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div>
                <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Split your salary</h1>
                <p className="mt-2 text-slate-600 dark:text-slate-300">Pick a starting plan. You can fine-tune it any time.</p>
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                {SPLIT_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setPresetId(p.id)
                      setBuckets(applyPreset(p))
                    }}
                    className={cx(
                      'rounded-2xl px-4 py-3 text-left ring-2 transition',
                      presetId === p.id
                        ? 'bg-accent-50 ring-accent-500 dark:bg-accent-500/10'
                        : 'bg-slate-100 ring-transparent hover:ring-slate-300 dark:bg-slate-800 dark:hover:ring-slate-600',
                    )}
                  >
                    <div className="font-bold text-slate-900 dark:text-white">{p.label}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">{p.description}</div>
                  </button>
                ))}
              </div>
              <SplitDonut buckets={buckets} salary={salary} />
              {presetId === 'custom' ? (
                <SplitEditor buckets={buckets} onChange={setBuckets} salary={salary} currency={currency} />
              ) : (
                <ul className="grid grid-cols-2 gap-2 text-sm">
                  {buckets
                    .filter((b) => b.percent > 0)
                    .map((b) => (
                      <li key={b.id} className="flex items-center justify-between rounded-2xl bg-slate-100 px-3 py-2 dark:bg-slate-800">
                        <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                          <span className="h-2 w-2 rounded-full" style={{ background: b.color }} />
                          {b.name}
                        </span>
                        <span className="font-semibold tabular-nums text-slate-900 dark:text-white">{formatMoney(bucketAmount(salary, b.percent), currency)}</span>
                      </li>
                    ))}
                </ul>
              )}
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      <div className="mt-8 flex gap-3">
        {step > 0 && (
          <Button variant="secondary" onClick={() => go(-1)} aria-label="Back">
            <ArrowLeft size={18} />
          </Button>
        )}
        <Button className="flex-1 py-3.5 text-base" disabled={!canNext} onClick={() => go(1)}>
          {step === STEPS.length - 1 ? 'Finish' : 'Continue'} <ArrowRight size={18} />
        </Button>
      </div>
    </Shell>
  )
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-gradient-to-b from-accent-50 to-slate-50 px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))] dark:from-accent-950/40 dark:to-slate-950">
      <div className="mx-auto max-w-xl">
        <div className="mb-8 flex items-center gap-2 font-bold text-slate-900 dark:text-white">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-600 text-on-accent">
            <Wallet size={18} />
          </span>
          Paisa
        </div>
        <div className="rounded-3xl bg-white p-6 shadow-xl shadow-accent-900/5 ring-1 ring-slate-900/5 sm:p-8 dark:bg-slate-900 dark:ring-white/10">{children}</div>
      </div>
    </div>
  )
}
