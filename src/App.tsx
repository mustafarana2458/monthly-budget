import { BarChart3 } from 'lucide-react'
import { useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { ComingSoon } from './components/ComingSoon'
import { QuickAddProvider } from './components/QuickAdd'
import { ToastProvider } from './components/Toast'
import { BudgetScreen } from './screens/Budget'
import { HomeScreen } from './screens/Home'
import { Onboarding } from './screens/Onboarding'
import { SettingsScreen } from './screens/Settings'
import { TransactionsScreen } from './screens/Transactions'
import { WealthScreen } from './screens/Wealth'
import { AppProvider, useApp } from './store/AppStore'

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
  if (!data.settings.onboarded) return <Onboarding />

  return (
    <ToastProvider>
    <QuickAddProvider>
    <AppShell>
      <Routes>
        <Route path="/" element={<HomeScreen />} />
        <Route path="/transactions" element={<TransactionsScreen />} />
        <Route path="/budget" element={<BudgetScreen />} />
        <Route path="/wealth" element={<WealthScreen />} />
        <Route path="/reports" element={<ComingSoon title="Reports" phase={6} icon={BarChart3} description="Your 12-month cash flow, monthly table and yearly category view." />} />
        <Route path="/settings" element={<SettingsScreen />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
    </QuickAddProvider>
    </ToastProvider>
  )
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Root />
      </BrowserRouter>
    </AppProvider>
  )
}
