import { Suspense, lazy, useEffect, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { QuickAddProvider } from './components/QuickAdd'
import { ScreenSkeleton } from './components/ScreenSkeleton'
import { ToastProvider } from './components/Toast'
import { LockProvider, useLock } from './lock/LockProvider'
import { LockScreen } from './lock/LockScreen'
import { UpdatePrompt } from './pwa/UpdatePrompt'
import { DueNotifier } from './reminders/ui'
import { AppProvider, useApp } from './store/AppStore'

// Each screen is its own chunk, loaded on first visit (and precached by the service worker).
const HomeScreen = lazy(() => import('./screens/Home').then((m) => ({ default: m.HomeScreen })))
const TransactionsScreen = lazy(() => import('./screens/Transactions').then((m) => ({ default: m.TransactionsScreen })))
const BudgetScreen = lazy(() => import('./screens/Budget').then((m) => ({ default: m.BudgetScreen })))
const WealthScreen = lazy(() => import('./screens/Wealth').then((m) => ({ default: m.WealthScreen })))
const ReportsScreen = lazy(() => import('./screens/Reports').then((m) => ({ default: m.ReportsScreen })))
const SettingsScreen = lazy(() => import('./screens/Settings').then((m) => ({ default: m.SettingsScreen })))
const Onboarding = lazy(() => import('./screens/Onboarding').then((m) => ({ default: m.Onboarding })))

function useThemeClass() {
  const theme = useApp().data.settings.theme
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && mq.matches)
      document.documentElement.classList.toggle('dark', dark)
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#020617' : '#059669')
    }
    apply()
    if (theme !== 'system') return
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme])
}

function Root() {
  useThemeClass()
  const { data } = useApp()
  if (!data.settings.onboarded)
    return (
      <Suspense fallback={<div className="min-h-dvh bg-slate-50 dark:bg-slate-950" />}>
        <Onboarding />
      </Suspense>
    )

  return (
    <ToastProvider>
    <QuickAddProvider>
    <AppShell>
      <Suspense fallback={<ScreenSkeleton />}>
      <Routes>
        <Route path="/" element={<HomeScreen />} />
        <Route path="/transactions" element={<TransactionsScreen />} />
        <Route path="/budget" element={<BudgetScreen />} />
        <Route path="/wealth" element={<WealthScreen />} />
        <Route path="/reports" element={<ReportsScreen />} />
        <Route path="/settings" element={<SettingsScreen />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
    </AppShell>
    </QuickAddProvider>
    </ToastProvider>
  )
}

/** While locked: the app stays mounted (nothing is lost) but is blurred, inert and covered. */
function LockGate({ children }: { children: ReactNode }) {
  const { locked } = useLock()
  const onboarded = useApp().data.settings.onboarded
  return (
    <>
      <div inert={locked} aria-hidden={locked || undefined} className={locked ? 'pointer-events-none select-none blur-2xl' : undefined}>
        {children}
      </div>
      {locked && <LockScreen />}
      <DueNotifier enabled={!locked && onboarded} />
    </>
  )
}

export default function App() {
  return (
    <AppProvider>
      <LockProvider>
        <LockGate>
          <BrowserRouter>
            <Root />
          </BrowserRouter>
        </LockGate>
        <UpdatePrompt />
      </LockProvider>
    </AppProvider>
  )
}
