// Full-screen steps between signing in and the app: the upload question and the first download.
import { motion } from 'framer-motion'
import { CloudDownload, CloudUpload, Loader2, RefreshCw, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { AuthShell } from '../account/AuthScreens'
import { Button } from '../components/ui'
import { formatMoney } from '../lib/currency'
import { useApp } from '../store/AppStore'
import { useSync } from './SyncProvider'

export function UploadPrompt() {
  const { data } = useApp()
  const { chooseUpload, chooseFresh } = useSync()
  const [confirmFresh, setConfirmFresh] = useState(false)
  const s = data.settings
  const counts = [
    [data.transactions.length, 'transactions'],
    [data.goals.filter((g) => !g.builtIn).length, 'goals'],
    [data.recurring.length, 'recurring items'],
    [data.loans.length + data.installments.length + data.committees.length + data.investments.length + data.insurance.length, 'wealth records'],
  ].filter(([n]) => (n as number) > 0) as [number, string][]

  return (
    <AuthShell>
      <div className="space-y-5">
        <motion.div
          initial={{ y: 8, opacity: 0 }}
          animate={{ y: [0, -6, 0], opacity: 1 }}
          transition={{ y: { duration: 2.4, repeat: Infinity, ease: 'easeInOut' } }}
          className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-accent-100 text-accent-600 dark:bg-accent-500/15 dark:text-accent-400"
        >
          <CloudUpload size={32} />
        </motion.div>
        <div className="text-center">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Upload the data on this device to your account?</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            This device already has a Paisa budget{s.name ? ` for ${s.name}` : ''}
            {s.monthlySalary ? ` (salary ${formatMoney(s.monthlySalary, s.currency)})` : ''}.
          </p>
        </div>
        {counts.length > 0 && (
          <ul className="flex flex-wrap justify-center gap-2">
            {counts.map(([n, label]) => (
              <li key={label} className="rounded-full bg-slate-100 px-3 py-1 text-sm font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                {n} {label}
              </li>
            ))}
          </ul>
        )}
        <Button className="w-full py-3 text-base" onClick={chooseUpload}>
          <CloudUpload size={18} /> Upload to my account
        </Button>
        {!confirmFresh ? (
          <Button variant="secondary" className="w-full py-3 text-base" onClick={() => setConfirmFresh(true)}>
            <Sparkles size={18} /> Start fresh
          </Button>
        ) : (
          <div className="space-y-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-100 dark:ring-amber-500/30">
            <p>
              Your account starts with its own data (or what you already saved from another device). The budget on this device is <b>not deleted</b>: a backup
              file is downloaded now, and a copy is kept in this browser so you can restore it later from Settings → Your data.
            </p>
            <div className="flex gap-2">
              <Button variant="secondary" className="flex-1" onClick={() => setConfirmFresh(false)}>
                Back
              </Button>
              <Button className="flex-1" onClick={chooseFresh}>
                Start fresh
              </Button>
            </div>
          </div>
        )}
      </div>
    </AuthShell>
  )
}

export function FirstSyncScreen() {
  const { phase, retryLoad } = useSync()
  const failed = phase === 'loadError'
  return (
    <AuthShell>
      <div className="space-y-5 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-accent-100 text-accent-600 dark:bg-accent-500/15 dark:text-accent-400">
          {failed ? <CloudDownload size={32} /> : <Loader2 size={32} className="animate-spin" />}
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{failed ? "Couldn't reach your account" : 'Getting your budget ready…'}</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            {failed ? 'Check your internet connection and try again.' : 'Syncing your data with this device. This only takes a moment.'}
          </p>
        </div>
        {failed && (
          <Button className="w-full" onClick={retryLoad}>
            <RefreshCw size={18} /> Try again
          </Button>
        )}
      </div>
    </AuthShell>
  )
}

export function Splash() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-50 dark:bg-slate-950">
      <Loader2 size={28} className="animate-spin text-accent-600" />
    </div>
  )
}
