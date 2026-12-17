import { MotionConfig } from 'framer-motion'
import { Suspense, lazy, useEffect, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './account/AuthProvider'
import { AuthScreens, AuthShell, ResetPasswordScreen } from './account/AuthScreens'
import { applyAppearance, normalizeAppearance } from './appearance/model'
import { AppShell } from './components/AppShell'
import { QuickAddProvider } from './components/QuickAdd'
import { ScreenSkeleton } from './components/ScreenSkeleton'
import { ToastProvider } from './components/Toast'
import { LockProvider, useLock } from './lock/LockProvider'
import { LockScreen } from './lock/LockScreen'
import { UpdatePrompt } from './pwa/UpdatePrompt'
import { DueNotifier } from './reminders/ui'
import { AppProvider, useApp } from './store/AppStore'
import { SyncProvider, useSync } from './sync/SyncProvider'
import { FirstSyncScreen, Splash, UploadPrompt } from './sync/SyncScreens'

// Each screen is its own chunk, loaded on first visit (and precached by the service worker).
const HomeScreen = lazy(() => import('./screens/Home').then((m) => ({ default: m.HomeScreen })))
const TransactionsScreen = lazy(() => import('./screens/Transactions').then((m) => ({ default: m.TransactionsScreen })))
const BudgetScreen = lazy(() => import('./screens/Budget').then((m) => ({ default: m.BudgetScreen })))
const WealthScreen = lazy(() => import('./screens/Wealth').then((m) => ({ default: m.WealthScreen })))
const ReportsScreen = lazy(() => import('./screens/Reports').then((m) => ({ default: m.ReportsScreen })))
const SettingsScreen = lazy(() => import('./screens/Settings').then((m) => ({ default: m.SettingsScreen })))
const Onboarding = lazy(() => import('./screens/Onboarding').then((m) => ({ default: m.Onboarding })))

/** Light/dark class plus accent, tint, font size, corners and motion on <html>. */
function useAppearance() {
  const { theme, appearance } = useApp().data.settings
  const a = normalizeAppearance(appearance)
  const key = JSON.stringify(a)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && mq.matches)
      document.documentElement.classList.toggle('dark', dark)
      applyAppearance(a, dark)
    }
    apply()
    if (theme !== 'system') return
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme, key])
  return a
}

function Root() {
  const { data } = useApp()
  const auth = useAuth()
  const sync = useSync()
  const { pathname } = useLocation()

  // A password-reset link works whether or not someone is signed in on this device.
  if (pathname === '/reset-password')
    return (
      <AuthShell>
        <ResetPasswordScreen />
      </AuthShell>
    )
  if (auth.status === 'loading') return <Splash />
  if (auth.status === 'signedOut')
    return <AuthScreens />
  if (sync.phase === 'ask') return <UploadPrompt />
  if (sync.phase === 'idle') return <Splash />
  if (sync.phase === 'loading' || sync.phase === 'loadError') return <FirstSyncScreen />
  // Signed in: the auth pages have nothing to show.
  if (['/login', '/signup', '/check-email', '/forgot-password'].includes(pathname)) return <Navigate to="/" replace />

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
  const signedIn = useAuth().status === 'signedIn'
  const onboarded = useApp().data.settings.onboarded && signedIn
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

function Motion({ children }: { children: ReactNode }) {
  const a = useAppearance()
  return <MotionConfig reducedMotion={a.reduceMotion ? 'always' : 'user'}>{children}</MotionConfig>
}

export default function App() {
  return (
    <AppProvider>
      <Motion>
        <LockProvider>
          <AuthProvider>
            <SyncProvider>
              <LockGate>
                <BrowserRouter>
                  <Root />
                </BrowserRouter>
              </LockGate>
              <UpdatePrompt />
            </SyncProvider>
          </AuthProvider>
        </LockProvider>
      </Motion>
    </AppProvider>
  )
}
