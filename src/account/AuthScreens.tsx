// Log in, sign up, check-your-inbox, forgot password and reset password screens.
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, Eye, EyeOff, Loader2, Lock, Mail, MailCheck, ShieldCheck, User, Wallet, WifiOff } from 'lucide-react'
import { useEffect, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Button, cx } from '../components/ui'
import { ApiError, api, errorMessage } from './api'
import { getAuthConfig, startGoogleSignIn, useAuth } from './AuthProvider'

/** Routes shown while signed out. */
export function AuthScreens() {
  const location = useLocation()
  return (
    <AuthShell>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={location.pathname}
          initial={{ opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -16 }}
          transition={{ duration: 0.2 }}
        >
          <Routes location={location}>
            <Route path="/login" element={<LoginScreen />} />
            <Route path="/signup" element={<SignUpScreen />} />
            <Route path="/check-email" element={<CheckEmailScreen />} />
            <Route path="/forgot-password" element={<ForgotPasswordScreen />} />
            <Route path="/reset-password" element={<ResetPasswordScreen />} />
            <Route path="*" element={<Navigate to={{ pathname: '/login', search: location.search }} replace />} />
          </Routes>
        </motion.div>
      </AnimatePresence>
    </AuthShell>
  )
}

export function AuthShell({ children }: { children: ReactNode }) {
  const online = useOnline()
  return (
    <div className="relative min-h-dvh overflow-hidden bg-slate-50 px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))] dark:bg-slate-950">
      {/* Soft animated glow in the accent color */}
      <motion.div
        aria-hidden
        className="pointer-events-none absolute -top-40 left-1/2 h-[28rem] w-[28rem] -translate-x-1/2 rounded-full bg-accent-400/30 blur-3xl dark:bg-accent-600/20"
        animate={{ scale: [1, 1.12, 1], opacity: [0.7, 1, 0.7] }}
        transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
      />
      <div className="relative mx-auto flex max-w-md flex-col">
        <motion.div initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="mb-8 flex flex-col items-center text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-600 text-on-accent shadow-lg shadow-accent-600/30">
            <Wallet size={26} />
          </span>
          <p className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">Paisa</p>
          <p className="text-sm text-slate-500 dark:text-slate-400">Your monthly budget, made simple</p>
        </motion.div>
        {!online && (
          <div className="mb-4 flex items-center gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-200 dark:ring-amber-500/30">
            <WifiOff size={16} className="shrink-0" /> You're offline. Connect to the internet to sign in.
          </div>
        )}
        <div className="rounded-3xl bg-white p-6 shadow-xl shadow-slate-900/5 ring-1 ring-slate-900/5 sm:p-8 dark:bg-slate-900 dark:ring-white/10">{children}</div>
        <p className="mt-6 text-center text-xs text-slate-400 dark:text-slate-500">Your data is private to your account and synced securely.</p>
      </div>
    </div>
  )
}

// ---------- Screens ----------

const AUTH_ERRORS: Record<string, string> = {
  INVALID_TOKEN: 'That link is invalid or has expired. Please ask for a new one.',
  TOKEN_EXPIRED: 'That link has expired. Log in to get a new verification email.',
  account_not_linked: 'This Google account could not be linked. Log in with your password first.',
  access_denied: 'Google sign-in was cancelled.',
}

function LoginScreen() {
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [email, setEmail] = useState(params.get('email') ?? '')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const urlError = params.get('error')
  const [error, setError] = useState<string | null>(urlError ? AUTH_ERRORS[urlError] ?? 'Sign-in did not work. Please try again.' : null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      await signIn(email, password)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'EMAIL_NOT_VERIFIED') {
        navigate(`/check-email?email=${encodeURIComponent(email.trim())}&resent=1`)
        return
      }
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Heading title="Welcome back" text="Log in to see your budget on any device." />
      <GoogleButton />
      <TextField icon={<Mail size={18} />} label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <PasswordField label="Password" autoComplete="current-password" value={password} onChange={setPassword} />
      <div className="-mt-1 text-right">
        <Link to={`/forgot-password${email ? `?email=${encodeURIComponent(email)}` : ''}`} className="text-sm font-semibold text-accent-600 hover:underline dark:text-accent-400">
          Forgot password?
        </Link>
      </div>
      <ErrorText error={error} />
      <SubmitButton busy={busy}>Log in</SubmitButton>
      <p className="text-center text-sm text-slate-500 dark:text-slate-400">
        New to Paisa?{' '}
        <Link to="/signup" className="font-semibold text-accent-600 hover:underline dark:text-accent-400">
          Create an account
        </Link>
      </p>
    </form>
  )
}

function SignUpScreen() {
  const { signUp } = useAuth()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (password.length < 8) return setError('Use at least 8 characters for your password.')
    setBusy(true)
    try {
      await signUp(name, email, password)
      navigate(`/check-email?email=${encodeURIComponent(email.trim())}`)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Heading title="Create your account" text="Free for 30 days. Your budget, synced across your devices." />
      <GoogleButton label="Sign up with Google" />
      <TextField icon={<User size={18} />} label="Name" autoComplete="name" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
      <TextField icon={<Mail size={18} />} label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <PasswordField label="Password" autoComplete="new-password" value={password} onChange={setPassword} showStrength />
      <ErrorText error={error} />
      <SubmitButton busy={busy}>Create account</SubmitButton>
      <p className="text-center text-sm text-slate-500 dark:text-slate-400">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-accent-600 hover:underline dark:text-accent-400">
          Log in
        </Link>
      </p>
    </form>
  )
}

function CheckEmailScreen() {
  const [params] = useSearchParams()
  const email = params.get('email') ?? ''
  const [cooldown, setCooldown] = useState(params.get('resent') ? 60 : 30)
  const [msg, setMsg] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (cooldown <= 0) return
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(t)
  }, [cooldown])

  const resend = async () => {
    setError(null)
    setMsg(null)
    try {
      await api('/api/auth/send-verification-email', { body: { email, callbackURL: `${window.location.origin}/` } })
      setMsg('Sent! Check your inbox (and the spam folder).')
      setCooldown(60)
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  return (
    <div className="space-y-5 text-center">
      <motion.div
        initial={{ scale: 0.6, rotate: -8, opacity: 0 }}
        animate={{ scale: 1, rotate: 0, opacity: 1 }}
        transition={{ type: 'spring', bounce: 0.5 }}
        className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-accent-100 text-accent-600 dark:bg-accent-500/15 dark:text-accent-400"
      >
        <MailCheck size={32} />
      </motion.div>
      <Heading title="Check your email" text={`We sent a verification link to ${email || 'your email'}. Open it on this device to finish setting up your account.`} center />
      {msg && <p className="text-sm font-medium text-accent-700 dark:text-accent-300">{msg}</p>}
      <ErrorText error={error} />
      <Button variant="secondary" className="w-full" disabled={cooldown > 0 || !email} onClick={resend}>
        {cooldown > 0 ? `Resend email in ${cooldown}s` : 'Resend email'}
      </Button>
      <BackToLogin email={email} />
    </div>
  )
}

function ForgotPasswordScreen() {
  const [params] = useSearchParams()
  const [email, setEmail] = useState(params.get('email') ?? '')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      await api('/api/auth/request-password-reset', { body: { email: email.trim(), redirectTo: `${window.location.origin}/reset-password` } })
      setSent(true)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  if (sent)
    return (
      <div className="space-y-5 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-accent-100 text-accent-600 dark:bg-accent-500/15 dark:text-accent-400">
          <MailCheck size={32} />
        </div>
        <Heading title="Check your email" text={`If ${email} has a Paisa account, a reset link is on its way. It works for 1 hour.`} center />
        <BackToLogin email={email} />
      </div>
    )

  return (
    <form onSubmit={submit} className="space-y-4">
      <Heading title="Forgot your password?" text="Enter your email and we'll send you a link to choose a new one." />
      <TextField icon={<Mail size={18} />} label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <ErrorText error={error} />
      <SubmitButton busy={busy}>Send reset link</SubmitButton>
      <BackToLogin email={email} />
    </form>
  )
}

export function ResetPasswordScreen() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const token = params.get('token')
  const urlError = params.get('error')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState<string | null>(urlError || !token ? AUTH_ERRORS.INVALID_TOKEN : null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (password.length < 8) return setError('Use at least 8 characters for your password.')
    if (password !== confirm) return setError('The two passwords do not match.')
    setBusy(true)
    try {
      await api('/api/auth/reset-password', { body: { newPassword: password, token } })
      setDone(true)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  if (done)
    return (
      <div className="space-y-5 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-accent-100 text-accent-600 dark:bg-accent-500/15 dark:text-accent-400">
          <ShieldCheck size={32} />
        </div>
        <Heading title="Password changed" text="You can now log in with your new password. For safety, other devices were logged out." center />
        <Button className="w-full" onClick={() => navigate('/login')}>
          Log in
        </Button>
      </div>
    )

  if (!token || urlError)
    return (
      <div className="space-y-5">
        <Heading title="Link expired" text="This reset link is invalid or has already been used." />
        <Button className="w-full" onClick={() => navigate('/forgot-password')}>
          Send a new link
        </Button>
        <BackToLogin />
      </div>
    )

  return (
    <form onSubmit={submit} className="space-y-4">
      <Heading title="Choose a new password" text="At least 8 characters. Use something you don't use elsewhere." />
      <PasswordField label="New password" autoComplete="new-password" value={password} onChange={setPassword} showStrength />
      <PasswordField label="Repeat new password" autoComplete="new-password" value={confirm} onChange={setConfirm} />
      <ErrorText error={error} />
      <SubmitButton busy={busy}>Save new password</SubmitButton>
    </form>
  )
}

// ---------- Pieces ----------

function Heading({ title, text, center }: { title: string; text: string; center?: boolean }) {
  return (
    <div className={cx('mb-2', center && 'text-center')}>
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{title}</h1>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{text}</p>
    </div>
  )
}

function BackToLogin({ email }: { email?: string }) {
  return (
    <Link
      to={`/login${email ? `?email=${encodeURIComponent(email)}` : ''}`}
      className="flex items-center justify-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
    >
      <ArrowLeft size={16} /> Back to log in
    </Link>
  )
}

function ErrorText({ error }: { error: string | null }) {
  return (
    <AnimatePresence>
      {error && (
        <motion.p
          role="alert"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          className="rounded-2xl bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-700 dark:bg-rose-500/10 dark:text-rose-300"
        >
          {error}
        </motion.p>
      )}
    </AnimatePresence>
  )
}

function SubmitButton({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <Button type="submit" disabled={busy} className="w-full py-3 text-base">
      {busy && <Loader2 size={18} className="animate-spin" />}
      {children}
    </Button>
  )
}

const fieldWrap =
  'flex items-center gap-2 rounded-2xl bg-slate-100 px-4 ring-2 ring-transparent transition focus-within:bg-white focus-within:ring-accent-500 dark:bg-slate-800 dark:focus-within:bg-slate-900'
const bareInput = 'min-w-0 flex-1 bg-transparent py-3 text-base text-slate-900 outline-none placeholder:text-slate-400 dark:text-white'

function TextField({ icon, label, ...props }: InputHTMLAttributes<HTMLInputElement> & { icon: ReactNode; label: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">{label}</span>
      <span className={fieldWrap}>
        <span className="text-slate-400">{icon}</span>
        <input {...props} className={bareInput} />
      </span>
    </label>
  )
}

function PasswordField({
  label,
  value,
  onChange,
  autoComplete,
  showStrength,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  autoComplete: string
  showStrength?: boolean
}) {
  const [show, setShow] = useState(false)
  const score = strength(value)
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">{label}</span>
      <span className={fieldWrap}>
        <Lock size={18} className="text-slate-400" />
        <input
          type={show ? 'text' : 'password'}
          autoComplete={autoComplete}
          required
          minLength={autoComplete === 'new-password' ? 8 : undefined}
          maxLength={128}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={bareInput}
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          className="-mr-2 rounded-full p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          aria-label={show ? 'Hide password' : 'Show password'}
        >
          {show ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </span>
      {showStrength && value && (
        <span className="mt-2 flex items-center gap-2">
          <span className="flex flex-1 gap-1">
            {[0, 1, 2, 3].map((i) => (
              <span
                key={i}
                className={cx(
                  'h-1.5 flex-1 rounded-full transition-colors',
                  i < score ? (score <= 1 ? 'bg-rose-500' : score === 2 ? 'bg-amber-500' : 'bg-accent-500') : 'bg-slate-200 dark:bg-slate-700',
                )}
              />
            ))}
          </span>
          <span className="w-14 text-right text-xs text-slate-500 dark:text-slate-400">{['Too short', 'Weak', 'Okay', 'Good', 'Strong'][score]}</span>
        </span>
      )}
    </label>
  )
}

function strength(p: string): number {
  if (p.length < 8) return 0
  let s = 1
  if (p.length >= 12) s++
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++
  if (/\d/.test(p) && /[^A-Za-z0-9]/.test(p)) s++
  return Math.min(s, 4)
}

function GoogleButton({ label = 'Continue with Google' }: { label?: string }) {
  const [enabled, setEnabled] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    void getAuthConfig().then((c) => live && setEnabled(c.google))
    return () => {
      live = false
    }
  }, [])
  if (!enabled) return null
  return (
    <div className="space-y-4">
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          setError(null)
          try {
            await startGoogleSignIn()
          } catch (err) {
            setError(errorMessage(err))
            setBusy(false)
          }
        }}
        className="flex w-full items-center justify-center gap-3 rounded-2xl bg-white px-4 py-3 text-sm font-semibold text-slate-800 ring-1 ring-slate-300 transition hover:bg-slate-50 active:scale-[0.98] dark:bg-slate-800 dark:text-white dark:ring-slate-700 dark:hover:bg-slate-700"
      >
        {busy ? <Loader2 size={18} className="animate-spin" /> : <GoogleLogo />}
        {label}
      </button>
      <ErrorText error={error} />
      <div className="flex items-center gap-3 text-xs font-medium uppercase tracking-wide text-slate-400">
        <span className="h-px flex-1 bg-slate-200 dark:bg-slate-700" /> or <span className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
      </div>
    </div>
  )
}

function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}

export function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return online
}
