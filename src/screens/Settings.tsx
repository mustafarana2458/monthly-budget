import { Check, Download, FileSpreadsheet, Fingerprint, KeyRound, Lock, Pencil, Plus, Share, ShieldCheck, Smartphone, Sparkles, SquarePlus, Trash2, Upload } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useToast } from '../components/Toast'
import { Button, Card, ConfirmDialog, Field, Input, MoneyInput, Segmented, Sheet, cx, inputClass } from '../components/ui'
import { CURRENCIES, formatMoney } from '../lib/currency'
import { todayISO } from '../lib/dates'
import { COLOR_PALETTE, EMOJI_CHOICES, isFallbackCategory } from '../lib/defaults'
import { buildDemoData } from '../lib/demo'
import { downloadBlob } from '../lib/download'
import { backupJSON, listLocalBackups, parseBackup, type ParsedBackup } from '../lib/storage'
import type { AppData, Category, CategoryKind } from '../lib/types'
import { AccountSection } from '../account/AccountSection'
import { AppearanceSection } from '../appearance/AppearanceSection'
import { cryptoAvailable, isValidPin } from '../lock/crypto'
import { AUTO_LOCK_OPTIONS, useLock, type AutoLockMinutes } from '../lock/LockProvider'
import { biometricAvailable, registerBiometric } from '../lock/webauthn'
import { isIOS, useInstall } from '../pwa/install'
import { useApp } from '../store/AppStore'

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <Card>
      <h2 className="text-base font-bold text-slate-900 dark:text-white">{title}</h2>
      {description && <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{description}</p>}
      <div className="mt-4">{children}</div>
    </Card>
  )
}

export function SettingsScreen() {
  const { data, updateSettings, resetAll } = useApp()
  const { forget: forgetLock } = useLock()
  const s = data.settings
  const [confirmReset, setConfirmReset] = useState(false)

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Settings</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Changes save automatically and sync to your account.</p>
      </header>

      <AccountSection />

      <InstallSection />

      <AppLockSection />

      <Section title="Money" description="Your salary drives the budget plan.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Currency">
            <select className={inputClass} value={s.currency} onChange={(e) => updateSettings({ currency: e.target.value })}>
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name} ({c.symbol})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Salary day" hint="Day of the month your salary arrives.">
            <select className={inputClass} value={s.salaryDay} onChange={(e) => updateSettings({ salaryDay: Number(e.target.value) })}>
              {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>
                  {d}
                  {d === 1 ? 'st' : d === 2 ? 'nd' : d === 3 ? 'rd' : d === 21 ? 'st' : d === 22 ? 'nd' : d === 23 ? 'rd' : d === 31 ? 'st' : 'th'}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Monthly salary (take-home)">
            <MoneyInput value={s.monthlySalary} onChange={(n) => updateSettings({ monthlySalary: n })} currency={s.currency} />
          </Field>
          <Field label="Opening cash balance" hint="What you had when you started using Paisa.">
            <MoneyInput value={s.openingBalance} onChange={(n) => updateSettings({ openingBalance: n })} currency={s.currency} />
          </Field>
          <Field label="Emergency fund target" hint="Usually 3–6 months of expenses. Linked to your Emergency Fund goal.">
            <MoneyInput value={s.emergencyFundTarget} onChange={(n) => updateSettings({ emergencyFundTarget: n })} currency={s.currency} />
          </Field>
        </div>
        <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">Number format: {formatMoney(125000, s.currency)}</p>
      </Section>

      <AppearanceSection />

      <CategoriesSection />

      <DataSection />

      <Section title="Danger zone">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-slate-600 dark:text-slate-300">Delete all your budget data, on this device and in your account, and start over with onboarding. Your account stays.</p>
          <Button variant="danger" onClick={() => setConfirmReset(true)}>
            <Trash2 size={16} /> Reset all data
          </Button>
        </div>
      </Section>

      <ConfirmDialog
        open={confirmReset}
        danger
        title="Reset all data?"
        message="This permanently deletes your settings, categories, transactions, goals and wealth records from this device and from your account (on every device). Your login stays. It cannot be undone."
        confirmLabel="Yes, delete everything"
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          setConfirmReset(false)
          resetAll()
          forgetLock()
        }}
      />
    </div>
  )
}

function CategoriesSection() {
  const { data, deleteCategory } = useApp()
  const [editing, setEditing] = useState<Category | 'new' | null>(null)
  const [toDelete, setToDelete] = useState<Category | null>(null)
  const usage = (id: string) => data.transactions.filter((t) => t.categoryId === id).length + data.recurring.filter((r) => r.categoryId === id).length

  return (
    <Section title="Categories" description="Expense categories belong to a bucket of your salary split. Income categories describe where money comes from.">
      <div className="space-y-5">
        {[
          ...data.buckets.map((b) => ({ id: b.id, name: b.name, color: b.color, cats: data.categories.filter((c) => c.kind === 'expense' && c.bucketId === b.id) })),
          { id: '__income', name: 'Income', color: '#10b981', cats: data.categories.filter((c) => c.kind === 'income') },
        ].map((b) => {
          const cats = b.cats
          if (!cats.length) return null
          return (
            <div key={b.id}>
              <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                <span className="h-2 w-2 rounded-full" style={{ background: b.color }} />
                {b.name}
              </div>
              <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-slate-50 dark:divide-slate-800 dark:bg-slate-800/50">
                {cats.map((c) => (
                  <li key={c.id} className="flex items-center gap-3 px-3 py-2.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xl" style={{ background: `${c.color}22` }}>
                      {c.emoji}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium text-slate-900 dark:text-white">{c.name}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {c.kind === 'income' ? 'Income' : c.monthlyLimit > 0 ? `Limit ${formatMoney(c.monthlyLimit, data.settings.currency)} / month` : 'No limit set'}
                      </div>
                    </div>
                    <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: c.color }} />
                    <button className="rounded-full p-2 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700" onClick={() => setEditing(c)} aria-label={`Edit ${c.name}`}>
                      <Pencil size={16} />
                    </button>
                    {!isFallbackCategory(c.id) && (
                      <button className="rounded-full p-2 text-slate-500 hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-500/15" onClick={() => setToDelete(c)} aria-label={`Delete ${c.name}`}>
                        <Trash2 size={16} />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
        <Button variant="secondary" className="w-full" onClick={() => setEditing('new')}>
          <Plus size={16} /> Add category
        </Button>
      </div>

      <CategoryEditor key={editing === 'new' ? 'new' : editing?.id ?? 'none'} target={editing} onClose={() => setEditing(null)} />

      <ConfirmDialog
        open={!!toDelete}
        danger
        title={`Delete ${toDelete?.name ?? ''}?`}
        message={
          toDelete && usage(toDelete.id) > 0
            ? `${usage(toDelete.id)} transaction(s) or recurring item(s) use this category. They will be moved to "${toDelete.kind === 'income' ? 'Other Income' : 'Other'}".`
            : 'This category is not used yet.'
        }
        confirmLabel="Delete category"
        onCancel={() => setToDelete(null)}
        onConfirm={() => {
          if (toDelete) deleteCategory(toDelete.id)
          setToDelete(null)
        }}
      />
    </Section>
  )
}

function CategoryEditor({ target, onClose }: { target: Category | 'new' | null; onClose: () => void }) {
  const { data, addCategory, updateCategory } = useApp()
  const existing = target && target !== 'new' ? target : null
  const [name, setName] = useState(existing?.name ?? '')
  const [emoji, setEmoji] = useState(existing?.emoji ?? '📦')
  const [color, setColor] = useState(existing?.color ?? COLOR_PALETTE[0])
  const [bucketId, setBucketId] = useState(existing?.bucketId ?? data.buckets[0]?.id ?? 'needs')
  const [limit, setLimit] = useState(existing?.monthlyLimit ?? 0)
  const [kind, setKind] = useState<CategoryKind>(existing?.kind ?? 'expense')

  const duplicate = data.categories.some((c) => c.id !== existing?.id && c.kind === kind && c.name.trim().toLowerCase() === name.trim().toLowerCase())
  const valid = name.trim().length > 0 && !duplicate

  const save = () => {
    if (!valid) return
    const payload =
      kind === 'income'
        ? { kind, name: name.trim(), emoji: emoji.trim() || '💰', color, bucketId: '', monthlyLimit: 0 }
        : { kind, name: name.trim(), emoji: emoji.trim() || '📦', color, bucketId, monthlyLimit: limit }
    if (existing) updateCategory(existing.id, payload)
    else addCategory(payload)
    onClose()
  }

  return (
    <Sheet open={!!target} onClose={onClose} title={existing ? 'Edit category' : 'New category'}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        {!existing && (
          <Segmented<CategoryKind>
            value={kind}
            onChange={setKind}
            options={[
              { value: 'expense', label: 'Expense' },
              { value: 'income', label: 'Income' },
            ]}
          />
        )}
        <div className="flex items-end gap-3">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-3xl" style={{ background: `${color}22` }}>
            {emoji || '📦'}
          </span>
          <Field label="Name" hint={duplicate ? 'A category with this name already exists.' : undefined}>
            <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={30} placeholder="e.g. Coffee" />
          </Field>
        </div>

        <div>
          <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Emoji</span>
          <div className="grid grid-cols-9 gap-1">
            {EMOJI_CHOICES.map((e) => (
              <button
                key={e}
                type="button"
                onClick={() => setEmoji(e)}
                className={cx('aspect-square rounded-xl text-xl transition', emoji === e ? 'bg-accent-100 ring-2 ring-accent-500 dark:bg-accent-500/20' : 'hover:bg-slate-100 dark:hover:bg-slate-800')}
              >
                {e}
              </button>
            ))}
          </div>
          <Input className="mt-2" value={emoji} onChange={(e) => setEmoji([...e.target.value].slice(-2).join(''))} placeholder="Or type any emoji" aria-label="Custom emoji" />
        </div>

        <div>
          <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Color</span>
          <div className="flex flex-wrap gap-2">
            {COLOR_PALETTE.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                aria-label={`Color ${c}`}
                className="flex h-8 w-8 items-center justify-center rounded-full ring-offset-2 transition dark:ring-offset-slate-900"
                style={{ background: c, boxShadow: color === c ? `0 0 0 2px ${c}` : undefined }}
              >
                {color === c && <Check size={16} className="text-white" />}
              </button>
            ))}
          </div>
        </div>

        {kind === 'expense' && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Bucket">
            <select className={inputClass} value={bucketId} onChange={(e) => setBucketId(e.target.value)}>
              {data.buckets.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Monthly limit">
            <MoneyInput value={limit} onChange={setLimit} currency={data.settings.currency} />
          </Field>
        </div>
        )}

        <div className="flex gap-3 pt-2">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" className="flex-1" disabled={!valid}>
            {existing ? 'Save changes' : 'Add category'}
          </Button>
        </div>
      </form>
    </Sheet>
  )
}

// ---------- Your data: Excel export, backup / restore, demo data ----------


function summarize(d: AppData) {
  const parts = [
    [d.transactions.length, 'transaction'],
    [d.goals.length, 'goal'],
    [d.investments.length, 'investment'],
    [d.loans.length, 'loan'],
    [d.installments.length, 'installment plan'],
    [d.committees.length, 'committee'],
    [d.insurance.length, 'insurance polic'],
    [d.recurring.length, 'recurring item'],
  ] as const
  return parts
    .filter(([n]) => n > 0)
    .map(([n, label]) => (label.endsWith('polic') ? `${n} ${label}${n === 1 ? 'y' : 'ies'}` : `${n} ${label}${n === 1 ? '' : 's'}`))
    .join(', ')
}

function DataRow({ icon, title, text, action }: { icon: ReactNode; title: string; text: string; action: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-50 text-accent-700 dark:bg-accent-500/10 dark:text-accent-300">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="font-medium text-slate-900 dark:text-white">{title}</p>
        <p className="text-sm text-slate-500 dark:text-slate-400">{text}</p>
      </div>
      <div className="shrink-0">{action}</div>
    </div>
  )
}

function DataSection() {
  const { data, replaceData } = useApp()
  const toast = useToast()
  const navigate = useNavigate()
  const fileRef = useRef<HTMLInputElement>(null)
  const [exporting, setExporting] = useState(false)
  const [pending, setPending] = useState<(ParsedBackup & { fileName: string }) | null>(null)
  const [confirmDemo, setConfirmDemo] = useState(false)
  const [localBackups] = useState(listLocalBackups)
  const hasData = data.transactions.length > 0 || data.investments.length > 0 || data.loans.length > 0 || data.installments.length > 0 || data.committees.length > 0 || data.recurring.length > 0 || data.insurance.length > 0

  const exportXlsx = async () => {
    setExporting(true)
    try {
      const { exportToExcel } = await import('../lib/exportXlsx')
      const name = await exportToExcel(data)
      toast({ message: <>Exported <b>{name}</b></> })
    } catch (err) {
      console.error(err)
      toast({ message: 'Export failed. Please try again.' })
    } finally {
      setExporting(false)
    }
  }

  const backup = () => {
    const name = downloadBackup(data)
    toast({ message: <>Saved <b>{name}</b>. Keep it somewhere safe.</> })
  }

  const pickFile = async (file: File | undefined) => {
    if (!file) return
    try {
      const parsed = parseBackup(await file.text())
      setPending({ ...parsed, fileName: file.name })
    } catch (err) {
      toast({ message: err instanceof Error ? err.message : 'Could not read that file.' })
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const loadDemo = () => {
    replaceData(buildDemoData(data))
    setConfirmDemo(false)
    toast({ message: 'Demo data loaded. Have a look around!' })
    navigate('/')
  }

  return (
    <Section title="Your data" description="Saved on this device and synced to your account. A backup file is still handy now and then.">
      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        <DataRow
          icon={<FileSpreadsheet size={20} />}
          title="Export to Excel"
          text="Transactions, Monthly Plan, Category Budget, Investments, Loans, Installments, Committees, Insurance and Goals."
          action={
            <Button variant="secondary" onClick={exportXlsx} disabled={exporting}>
              <Download size={16} /> {exporting ? 'Exporting…' : 'Export .xlsx'}
            </Button>
          }
        />
        <DataRow
          icon={<Download size={20} />}
          title="Backup"
          text="Download everything as a JSON file you can restore later or on another device."
          action={
            <Button variant="secondary" onClick={backup}>
              <Download size={16} /> Download backup
            </Button>
          }
        />
        <DataRow
          icon={<Upload size={20} />}
          title="Restore"
          text="Replace your data (here and in your account) with a backup file."
          action={
            <>
              <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => pickFile(e.target.files?.[0])} />
              <Button variant="secondary" onClick={() => fileRef.current?.click()}>
                <Upload size={16} /> Choose file
              </Button>
            </>
          }
        />
        {localBackups.length > 0 && (
          <DataRow
            icon={<Upload size={20} />}
            title="Data from before you signed in"
            text={`Kept on this device when you chose “Start fresh” (${new Date(localBackups[0].savedAt).toLocaleDateString('en-GB', { dateStyle: 'medium' })}).`}
            action={
              <Button
                variant="secondary"
                onClick={() => {
                  try {
                    setPending({ ...parseBackup(JSON.stringify(localBackups[0].data)), fileName: 'Data from before you signed in' })
                  } catch (err) {
                    toast({ message: err instanceof Error ? err.message : 'Could not read that copy.' })
                  }
                }}
              >
                <Upload size={16} /> Restore
              </Button>
            }
          />
        )}
        <DataRow
          icon={<Sparkles size={20} />}
          title="Load demo data"
          text="Six months of sample activity across every screen, to explore or show off the app."
          action={
            <Button variant="secondary" onClick={() => setConfirmDemo(true)}>
              <Sparkles size={16} /> Load demo
            </Button>
          }
        />
      </div>

      <ConfirmDialog
        open={!!pending}
        danger={hasData}
        title="Restore this backup?"
        message={
          pending && (
            <div className="space-y-2">
              <p>
                <b>{pending.fileName}</b>
                {pending.exportedAt && <> · saved {new Date(pending.exportedAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}</>}
              </p>
              <p>Contains: {summarize(pending.data) || 'settings only'}.</p>
              {hasData && <p className="font-medium text-rose-600 dark:text-rose-400">This replaces everything currently on this device. Download a backup first if you might need it.</p>}
            </div>
          )
        }
        confirmLabel="Restore"
        onCancel={() => setPending(null)}
        onConfirm={() => {
          if (pending) replaceData(pending.data)
          setPending(null)
          toast({ message: 'Backup restored.' })
        }}
      />

      <ConfirmDialog
        open={confirmDemo}
        danger={hasData}
        title="Load demo data?"
        message={
          hasData
            ? 'This replaces your current data with sample data. Download a backup first if you want to keep what you have.'
            : 'This fills the app with six months of sample transactions, goals, investments, loans, installments, committees and recurring bills. You can reset it any time.'
        }
        confirmLabel={hasData ? 'Replace with demo data' : 'Load demo data'}
        onCancel={() => setConfirmDemo(false)}
        onConfirm={loadDemo}
      />
    </Section>
  )
}

// ---------- Install as an app ----------

function InstallSection() {
  const { state, install } = useInstall()
  const toast = useToast()
  if (state === 'installed') return null

  return (
    <Section title="Install Paisa" description="Add Paisa to your home screen: it opens full screen and works offline.">
      {state === 'available' && (
        <Button
          onClick={async () => {
            if (await install()) toast({ message: 'Paisa is installed. Find it on your home screen.' })
          }}
        >
          <Smartphone size={16} /> Install app
        </Button>
      )}
      {state === 'ios' && (
        <ol className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
          <li className="flex items-center gap-2">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-100 text-xs font-bold text-accent-700 dark:bg-accent-500/15 dark:text-accent-300">1</span>
            Tap <Share size={16} className="inline text-sky-600 dark:text-sky-400" aria-label="Share" /> <b>Share</b> in Safari's toolbar.
          </li>
          <li className="flex items-center gap-2">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-100 text-xs font-bold text-accent-700 dark:bg-accent-500/15 dark:text-accent-300">2</span>
            Choose <SquarePlus size={16} className="inline" aria-hidden /> <b>Add to Home Screen</b>, then <b>Add</b>.
          </li>
        </ol>
      )}
      {state === 'unsupported' && (
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Open Paisa in <b>Chrome</b> on Android (menu ⋮ → <b>Install app</b>) or <b>Safari</b> on iPhone (Share → <b>Add to Home Screen</b>). On a computer, use the install icon in Chrome or Edge's address bar.
        </p>
      )}
    </Section>
  )
}

function downloadBackup(data: AppData): string {
  const name = `paisa-backup-${todayISO()}.json`
  downloadBlob(new Blob([backupJSON(data)], { type: 'application/json' }), name)
  return name
}

// ---------- App lock ----------

function PinInput({ label, value, onChange, autoFocus, hint }: { label: string; value: string; onChange: (v: string) => void; autoFocus?: boolean; hint?: string }) {
  return (
    <Field label={label} hint={hint}>
      <Input
        type="password"
        inputMode="numeric"
        autoComplete="off"
        autoFocus={autoFocus}
        maxLength={6}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
        className="text-center text-2xl tracking-[0.5em]"
        placeholder="••••"
      />
    </Field>
  )
}

const bioName = () => (isIOS() ? 'Face ID / Touch ID' : 'fingerprint')

function useBiometricSupport() {
  const [ok, setOk] = useState(false)
  useEffect(() => {
    biometricAvailable().then(setOk)
  }, [])
  return ok
}

function BiometricButton() {
  const { config, setBiometric } = useLock()
  const { data } = useApp()
  const toast = useToast()
  const supported = useBiometricSupport()
  const [busy, setBusy] = useState(false)
  if (!config) return null
  if (config.biometric)
    return (
      <Button variant="secondary" onClick={() => setBiometric(null)}>
        <Fingerprint size={16} /> Turn off {bioName()}
      </Button>
    )
  if (!supported) return <p className="text-xs text-slate-500 dark:text-slate-400">Fingerprint / Face ID isn't available in this browser. Your PIN works everywhere.</p>
  return (
    <Button
      variant="secondary"
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        try {
          setBiometric(await registerBiometric(data.settings.name))
          toast({ message: `${bioName()[0].toUpperCase()}${bioName().slice(1)} unlock is on. Your PIN still works as a fallback.` })
        } catch (err) {
          console.warn(err)
          toast({ message: `Couldn't set up ${bioName()}. You can try again any time.` })
        } finally {
          setBusy(false)
        }
      }}
    >
      <Fingerprint size={16} /> Use {bioName()}
    </Button>
  )
}

function AppLockSection() {
  const lock = useLock()
  const [sheet, setSheet] = useState<'setup' | 'change' | 'off' | null>(null)
  const close = () => setSheet(null)

  return (
    <Section title="App lock" description="Ask for a PIN (or fingerprint / Face ID) when Paisa opens, comes back from the background, or sits idle.">
      {!cryptoAvailable() ? (
        <p className="text-sm text-slate-600 dark:text-slate-300">App lock needs a secure (https) connection. It works on the installed app and the live site.</p>
      ) : !lock.enabled ? (
        <Button onClick={() => setSheet('setup')}>
          <Lock size={16} /> Turn on app lock
        </Button>
      ) : (
        <div className="space-y-4">
          <p className="flex items-center gap-2 text-sm font-medium text-accent-700 dark:text-accent-300">
            <ShieldCheck size={18} /> App lock is on{lock.config?.biometric ? ` · ${bioName()} enabled` : ''}
          </p>
          <div>
            <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Lock after inactivity</span>
            <Segmented<string>
              value={String(lock.config?.autoLockMin ?? 5)}
              onChange={(v) => lock.setAutoLock(Number(v) as AutoLockMinutes)}
              options={AUTO_LOCK_OPTIONS.map((m) => ({ value: String(m), label: `${m} min` }))}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <BiometricButton />
            <Button variant="secondary" onClick={lock.lock}>
              <Lock size={16} /> Lock now
            </Button>
            <Button variant="secondary" onClick={() => setSheet('change')}>
              <KeyRound size={16} /> Change PIN
            </Button>
            <Button variant="ghost" onClick={() => setSheet('off')}>
              Turn off
            </Button>
          </div>
        </div>
      )}
      <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
        The lock hides Paisa's screens on this device. Data in the browser isn't encrypted, so keep your phone's own screen lock on too. A forgotten PIN can only be fixed by resetting all data.
      </p>

      <Sheet open={sheet === 'setup'} onClose={close} title="Set up app lock">
        {sheet === 'setup' && <LockSetup onDone={close} />}
      </Sheet>
      <Sheet open={sheet === 'change'} onClose={close} title="Change PIN">
        {sheet === 'change' && <ChangePin onDone={close} />}
      </Sheet>
      <Sheet open={sheet === 'off'} onClose={close} title="Turn off app lock">
        {sheet === 'off' && <TurnOff onDone={close} />}
      </Sheet>
    </Section>
  )
}

function LockSetup({ onDone }: { onDone: () => void }) {
  const { enable } = useLock()
  const { data } = useApp()
  const [step, setStep] = useState<'pin' | 'backup'>('pin')
  const [pin, setPin] = useState('')
  const [confirm, setConfirm] = useState('')
  const [minutes, setMinutes] = useState<AutoLockMinutes>(5)
  const [busy, setBusy] = useState(false)
  const [savedBackup, setSavedBackup] = useState(false)
  const mismatch = confirm.length >= pin.length && confirm.length > 0 && confirm !== pin
  const valid = isValidPin(pin) && pin === confirm

  if (step === 'backup')
    return (
      <div className="space-y-4">
        <p className="flex items-center gap-2 font-semibold text-accent-700 dark:text-accent-300">
          <ShieldCheck size={20} /> App lock is on.
        </p>
        <div className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-100 dark:ring-amber-500/30">
          <p className="font-semibold">Download a backup now.</p>
          <p className="mt-1">If you forget your PIN, the only way back in is to reset all data. With a backup file you can restore everything afterwards.</p>
          <Button
            className="mt-3"
            onClick={() => {
              downloadBackup(data)
              setSavedBackup(true)
            }}
          >
            <Download size={16} /> {savedBackup ? 'Backup downloaded ✓' : 'Download backup'}
          </Button>
        </div>
        <div>
          <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Faster unlock (optional)</span>
          <BiometricButton />
        </div>
        <Button className="w-full" onClick={onDone}>
          Done
        </Button>
      </div>
    )

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!valid || busy) return
        setBusy(true)
        await enable(pin, minutes)
        setBusy(false)
        setStep('backup')
      }}
    >
      <PinInput label="Choose a PIN (4–6 digits)" value={pin} onChange={setPin} autoFocus />
      <PinInput label="Confirm PIN" value={confirm} onChange={setConfirm} hint={mismatch ? "PINs don't match." : undefined} />
      <div>
        <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Lock after inactivity</span>
        <Segmented<string> value={String(minutes)} onChange={(v) => setMinutes(Number(v) as AutoLockMinutes)} options={AUTO_LOCK_OPTIONS.map((m) => ({ value: String(m), label: `${m} min` }))} />
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">Paisa also locks every time it opens and when you come back to it from another app. 5 wrong tries pause PIN entry for 30 seconds.</p>
      <Button type="submit" className="w-full" disabled={!valid || busy}>
        {busy ? 'Securing…' : 'Turn on app lock'}
      </Button>
    </form>
  )
}

function ChangePin({ onDone }: { onDone: () => void }) {
  const { changePin } = useLock()
  const toast = useToast()
  const [current, setCurrent] = useState('')
  const [pin, setPin] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const valid = isValidPin(current) && isValidPin(pin) && pin === confirm
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!valid || busy) return
        setBusy(true)
        const ok = await changePin(current, pin)
        setBusy(false)
        if (!ok) return setError('Current PIN is wrong.')
        toast({ message: 'PIN changed.' })
        onDone()
      }}
    >
      <PinInput label="Current PIN" value={current} onChange={setCurrent} autoFocus hint={error ?? undefined} />
      <PinInput label="New PIN (4–6 digits)" value={pin} onChange={setPin} />
      <PinInput label="Confirm new PIN" value={confirm} onChange={setConfirm} hint={confirm && confirm !== pin ? "PINs don't match." : undefined} />
      <Button type="submit" className="w-full" disabled={!valid || busy}>
        Change PIN
      </Button>
    </form>
  )
}

function TurnOff({ onDone }: { onDone: () => void }) {
  const { disable } = useLock()
  const toast = useToast()
  const [current, setCurrent] = useState('')
  const [error, setError] = useState<string | null>(null)
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!(await disable(current))) return setError('Wrong PIN.')
        toast({ message: 'App lock is off.' })
        onDone()
      }}
    >
      <PinInput label="Enter your PIN to turn the lock off" value={current} onChange={setCurrent} autoFocus hint={error ?? undefined} />
      <Button type="submit" variant="danger" className="w-full" disabled={!isValidPin(current)}>
        Turn off app lock
      </Button>
    </form>
  )
}
