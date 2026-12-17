import { motion } from 'framer-motion'
import { AlertTriangle, BarChart3, Cloud, CloudOff, Home, Loader2, PiggyBank, Plus, ReceiptText, Settings, Target, TriangleAlert, Wallet, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { ReminderBell } from '../reminders/ui'
import { useApp } from '../store/AppStore'
import { useSync } from '../sync/SyncProvider'
import { useQuickAdd } from './QuickAdd'
import { cx } from './ui'

export const NAV = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/transactions', label: 'Transactions', short: 'Activity', icon: ReceiptText },
  { to: '/budget', label: 'Budget Plan', short: 'Budget', icon: PiggyBank },
  { to: '/wealth', label: 'Goals & Wealth', short: 'Wealth', icon: Target },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: Settings },
]

// Mobile bottom nav shows 5 items; Settings lives in the mobile header instead.
const MOBILE_NAV = NAV.filter((n) => n.to !== '/settings')

export function AppShell({ children }: { children: ReactNode }) {
  const location = useLocation()
  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-slate-200 bg-white px-4 py-6 md:flex dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <Brand />
          <ReminderBell />
        </div>
        <div className="mt-3 px-1">
          <SyncPill />
        </div>
        <nav className="mt-8 space-y-1">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                cx(
                  'flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-semibold transition',
                  isActive
                    ? 'bg-accent-50 text-accent-700 dark:bg-accent-500/10 dark:text-accent-300'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800',
                )
              }
            >
              <Icon size={19} />
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>

      {/* Mobile header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200/70 bg-slate-50/80 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-lg md:hidden dark:border-slate-800/70 dark:bg-slate-950/80">
        <Brand />
        <div className="flex items-center gap-1">
          <SyncPill compact />
          <ReminderBell />
          <NavLink to="/settings" className="rounded-full p-2 text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800" aria-label="Settings">
            <Settings size={20} />
          </NavLink>
        </div>
      </header>

      <main className="pb-28 md:pb-10 md:pl-64">
        <StorageBanner />
        <motion.div
          key={location.pathname}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="mx-auto max-w-5xl px-4 py-5 md:px-8 md:py-8"
        >
          {children}
        </motion.div>
      </main>

      <AddButton />

      {/* Mobile bottom nav */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg md:hidden dark:border-slate-800 dark:bg-slate-900/90">
        {MOBILE_NAV.map(({ to, label, short, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              cx('flex flex-col items-center gap-1 py-2.5 text-[11px] font-semibold transition', isActive ? 'text-accent-600 dark:text-accent-400' : 'text-slate-500 dark:text-slate-400')
            }
          >
            <Icon size={22} />
            {short ?? label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}

function AddButton() {
  const { openQuickAdd } = useQuickAdd()
  return (
    <motion.button
      type="button"
      onClick={() => openQuickAdd()}
      whileTap={{ scale: 0.9 }}
      whileHover={{ scale: 1.05 }}
      aria-label="Add transaction"
      title="Add transaction"
      className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-accent-600 text-on-accent shadow-lg shadow-accent-600/30 hover:bg-accent-700 md:bottom-8 md:right-8 md:h-16 md:w-16"
    >
      <Plus size={28} strokeWidth={2.5} />
    </motion.button>
  )
}

/** Small Synced / Syncing / Offline indicator. Tapping it syncs now. */
export function SyncPill({ compact }: { compact?: boolean }) {
  const { status, pending, syncNow } = useSync()
  const view = {
    synced: { icon: <Cloud size={14} />, label: 'Synced', cls: 'text-accent-700 bg-accent-50 dark:text-accent-300 dark:bg-accent-500/10' },
    syncing: { icon: <Loader2 size={14} className="animate-spin" />, label: 'Syncing', cls: 'text-slate-600 bg-slate-100 dark:text-slate-300 dark:bg-slate-800' },
    offline: {
      icon: <CloudOff size={14} />,
      label: pending ? `Offline · ${pending} waiting` : 'Offline',
      cls: 'text-amber-800 bg-amber-50 dark:text-amber-200 dark:bg-amber-500/10',
    },
    error: { icon: <TriangleAlert size={14} />, label: 'Sync paused', cls: 'text-rose-700 bg-rose-50 dark:text-rose-300 dark:bg-rose-500/10' },
  }[status]
  const title =
    status === 'offline'
      ? `You're offline. ${pending ? `${pending} change${pending === 1 ? '' : 's'} will sync` : 'Changes will sync'} when you're back online.`
      : status === 'error'
        ? 'Could not sync. Tap to try again.'
        : status === 'syncing'
          ? 'Syncing with your account…'
          : 'All changes are saved to your account.'
  return (
    <button
      type="button"
      onClick={syncNow}
      title={title}
      aria-label={`${view.label}. ${title}`}
      className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition', view.cls)}
    >
      {view.icon}
      <span className={compact ? 'hidden min-[380px]:inline' : undefined}>{view.label}</span>
    </button>
  )
}

function Brand() {
  return (
    <div className="flex items-center gap-2 px-1 text-lg font-bold">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-600 text-on-accent">
        <Wallet size={18} />
      </span>
      Paisa
    </div>
  )
}

function StorageBanner() {
  const { loadIssue, saveFailed, dismissLoadIssue } = useApp()
  const msg = saveFailed
    ? 'Your browser is not letting Paisa save. Changes may be lost when you close this tab (private mode or full storage?).'
    : loadIssue === 'corrupt'
      ? 'Your saved data could not be read, so Paisa started fresh. A copy of the unreadable data was kept in this browser.'
      : loadIssue === 'unavailable'
        ? 'Browser storage is not available, so nothing will be saved.'
        : null
  if (!msg) return null
  return (
    <div className="mx-auto mt-4 flex max-w-5xl items-start gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200 md:mx-8 dark:bg-amber-500/10 dark:text-amber-200 dark:ring-amber-500/30">
      <AlertTriangle size={18} className="mt-0.5 shrink-0" />
      <span className="flex-1">{msg}</span>
      {!saveFailed && (
        <button onClick={dismissLoadIssue} aria-label="Dismiss" className="rounded-full p-1 hover:bg-amber-100 dark:hover:bg-amber-500/20">
          <X size={16} />
        </button>
      )}
    </div>
  )
}
