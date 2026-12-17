// Settings → Account: name, email, free trial, change password, log out, delete account.
import { Clock, KeyRound, Loader2, LogOut, Trash2, UserRound } from 'lucide-react'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { useToast } from '../components/Toast'
import { Button, Card, ConfirmDialog, Field, Input, Sheet } from '../components/ui'
import { useLock } from '../lock/LockProvider'
import { useApp } from '../store/AppStore'
import { useSync } from '../sync/SyncProvider'
import { ApiError, api, errorMessage } from './api'
import { useAuth } from './AuthProvider'

interface Me {
  plan: string
  trialEndsAt: string | null
  trialDaysLeft: number
}

function daysLeft(iso: string | null | undefined) {
  if (!iso) return null
  return Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000))
}

export function AccountSection() {
  const { user, setUser } = useAuth()
  const { updateSettings } = useApp()
  const sync = useSync()
  const { forget: forgetLock } = useLock()
  const toast = useToast()
  const [me, setMe] = useState<Me | null>(null)
  const [hasPassword, setHasPassword] = useState(true)
  const [name, setName] = useState(user?.name ?? '')
  const [savingName, setSavingName] = useState(false)
  const [sheet, setSheet] = useState<'password' | 'delete' | null>(null)
  const [unsynced, setUnsynced] = useState(0)
  const [signingOut, setSigningOut] = useState(false)

  useEffect(() => {
    api<Me>('/api/me').then(setMe).catch(() => {})
    api<{ providerId: string }[]>('/api/auth/list-accounts')
      .then((accts) => setHasPassword(accts.some((a) => a.providerId === 'credential')))
      .catch(() => {})
  }, [])

  useEffect(() => setName(user?.name ?? ''), [user?.name])

  if (!user) return null
  const trial = me ? me.trialDaysLeft : daysLeft(user.trialEndsAt)
  const plan = me?.plan ?? user.plan ?? 'trial'

  const saveName = async (e: FormEvent) => {
    e.preventDefault()
    const n = name.trim()
    if (!n || n === user.name) return
    setSavingName(true)
    try {
      await api('/api/auth/update-user', { body: { name: n } })
      setUser({ ...user, name: n })
      updateSettings({ name: n })
      toast({ message: 'Name updated.' })
    } catch (err) {
      toast({ message: errorMessage(err) })
    } finally {
      setSavingName(false)
    }
  }

  const doSignOut = async (force = false) => {
    setSigningOut(true)
    const left = await sync.signOut({ force })
    setSigningOut(false)
    if (left > 0) {
      setUnsynced(left)
      return
    }
    setUnsynced(0)
    forgetLock()
  }

  return (
    <Card>
      <div className="flex items-center gap-4">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-accent-600 text-xl font-bold text-on-accent">
          {(user.name || user.email).trim().charAt(0).toUpperCase() || <UserRound size={24} />}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-bold text-slate-900 dark:text-white">{user.name}</h2>
          <p className="truncate text-sm text-slate-500 dark:text-slate-400">{user.email}</p>
        </div>
      </div>

      {plan === 'trial' && trial !== null && (
        <div className="mt-4 flex items-center gap-3 rounded-2xl bg-accent-50 px-4 py-3 dark:bg-accent-500/10">
          <Clock size={18} className="shrink-0 text-accent-700 dark:text-accent-300" />
          <p className="text-sm font-medium text-accent-800 dark:text-accent-200">
            {trial > 0 ? (
              <>
                Free trial: <b>{trial} day{trial === 1 ? '' : 's'} left</b>
              </>
            ) : (
              'Your free trial has ended. Everything keeps working for now.'
            )}
          </p>
        </div>
      )}

      <form onSubmit={saveName} className="mt-5 flex items-end gap-2">
        <div className="flex-1">
          <Field label="Name">
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Your name" />
          </Field>
        </div>
        <Button type="submit" variant="secondary" disabled={savingName || !name.trim() || name.trim() === user.name}>
          {savingName ? <Loader2 size={16} className="animate-spin" /> : 'Save'}
        </Button>
      </form>

      <div className="mt-5 grid gap-2 sm:grid-cols-3">
        {hasPassword && (
          <Button variant="secondary" onClick={() => setSheet('password')}>
            <KeyRound size={16} /> Change password
          </Button>
        )}
        <Button variant="secondary" onClick={() => doSignOut()} disabled={signingOut}>
          {signingOut ? <Loader2 size={16} className="animate-spin" /> : <LogOut size={16} />} Log out
        </Button>
        <Button variant="ghost" className="text-rose-600 dark:text-rose-400" onClick={() => setSheet('delete')}>
          <Trash2 size={16} /> Delete account
        </Button>
      </div>
      <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Logging out removes your data from this device. It stays safe in your account.</p>

      <Sheet open={sheet === 'password'} onClose={() => setSheet(null)} title="Change password">
        <ChangePassword onDone={() => setSheet(null)} />
      </Sheet>
      <Sheet open={sheet === 'delete'} onClose={() => setSheet(null)} title="Delete account">
        <DeleteAccount
          hasPassword={hasPassword}
          onDeleted={() => {
            setSheet(null)
            forgetLock()
            sync.forgetDevice()
          }}
        />
      </Sheet>
      <ConfirmDialog
        open={unsynced > 0}
        danger
        title="Some changes haven't synced"
        message={`${unsynced} change${unsynced === 1 ? " hasn't" : "s haven't"} reached your account yet (you seem to be offline). If you log out now, ${unsynced === 1 ? 'it' : 'they'} will be lost. Connect to the internet first to keep ${unsynced === 1 ? 'it' : 'them'}.`}
        confirmLabel="Log out anyway"
        onCancel={() => setUnsynced(0)}
        onConfirm={() => doSignOut(true)}
      />
    </Card>
  )
}

function ChangePassword({ onDone }: { onDone: () => void }) {
  const toast = useToast()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [others, setOthers] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (next.length < 8) return setError('Use at least 8 characters for your new password.')
    if (next !== confirm) return setError('The two new passwords do not match.')
    setBusy(true)
    try {
      await api('/api/auth/change-password', { body: { currentPassword: current, newPassword: next, revokeOtherSessions: others } })
      toast({ message: 'Password changed. We emailed you a notice.' })
      onDone()
    } catch (err) {
      setError(err instanceof ApiError && err.code === 'INVALID_PASSWORD' ? 'Your current password is not right.' : errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Current password">
        <Input type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
      </Field>
      <Field label="New password" hint="At least 8 characters.">
        <Input type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={next} onChange={(e) => setNext(e.target.value)} />
      </Field>
      <Field label="Repeat new password">
        <Input type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </Field>
      <label className="flex items-center gap-3 text-sm text-slate-700 dark:text-slate-300">
        <input type="checkbox" checked={others} onChange={(e) => setOthers(e.target.checked)} className="h-5 w-5 accent-accent-600" />
        Log out my other devices
      </label>
      <FormError error={error} />
      <Button type="submit" className="w-full" disabled={busy}>
        {busy && <Loader2 size={16} className="animate-spin" />} Change password
      </Button>
    </form>
  )
}

function DeleteAccount({ hasPassword, onDeleted }: { hasPassword: boolean; onDeleted: () => void }) {
  const [password, setPassword] = useState('')
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      await api('/api/auth/delete-user', { body: hasPassword ? { password } : {} })
      onDeleted()
    } catch (err) {
      setError(
        err instanceof ApiError && err.code === 'SESSION_EXPIRED'
          ? 'For safety, please log out and log in again, then delete your account.'
          : err instanceof ApiError && err.code === 'INVALID_PASSWORD'
            ? 'That password is not right.'
            : errorMessage(err),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-sm text-slate-600 dark:text-slate-300">
        This permanently deletes your Paisa account and <b>all of its data</b> on our server: transactions, budgets, goals, wealth records and settings. It
        also removes the data from this device. This cannot be undone.
      </p>
      <p className="text-sm text-slate-600 dark:text-slate-300">Tip: download a backup from “Your data” first if you might want it later.</p>
      {hasPassword && (
        <Field label="Your password">
          <Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
      )}
      <Field label='Type "DELETE" to confirm'>
        <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoCapitalize="characters" />
      </Field>
      <FormError error={error} />
      <Button type="submit" variant="danger" className="w-full" disabled={busy || typed.trim() !== 'DELETE' || (hasPassword && !password)}>
        {busy && <Loader2 size={16} className="animate-spin" />} Delete my account forever
      </Button>
    </form>
  )
}

function FormError({ error }: { error: ReactNode }) {
  if (!error) return null
  return <p className="rounded-2xl bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">{error}</p>
}
