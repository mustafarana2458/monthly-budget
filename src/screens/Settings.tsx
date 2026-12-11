import { Check, Monitor, Moon, Pencil, Plus, Sun, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Button, Card, ConfirmDialog, Field, Input, MoneyInput, Segmented, Sheet, cx, inputClass } from '../components/ui'
import { CURRENCIES, formatMoney } from '../lib/currency'
import { COLOR_PALETTE, EMOJI_CHOICES, isFallbackCategory } from '../lib/defaults'
import type { Category, CategoryKind, ThemeMode } from '../lib/types'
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
  const s = data.settings
  const [confirmReset, setConfirmReset] = useState(false)

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Settings</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Changes save automatically on this device.</p>
      </header>

      <Section title="Profile">
        <Field label="Name">
          <Input value={s.name} onChange={(e) => updateSettings({ name: e.target.value })} maxLength={40} placeholder="Your name" />
        </Field>
      </Section>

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

      <Section title="Appearance">
        <Segmented<ThemeMode>
          value={s.theme}
          onChange={(theme) => updateSettings({ theme })}
          options={[
            { value: 'light', label: <><Sun size={16} /> Light</> },
            { value: 'dark', label: <><Moon size={16} /> Dark</> },
            { value: 'system', label: <><Monitor size={16} /> System</> },
          ]}
        />
      </Section>

      <CategoriesSection />

      <Section title="Danger zone">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-slate-600 dark:text-slate-300">Delete everything on this device and start over with onboarding.</p>
          <Button variant="danger" onClick={() => setConfirmReset(true)}>
            <Trash2 size={16} /> Reset all data
          </Button>
        </div>
      </Section>

      <ConfirmDialog
        open={confirmReset}
        danger
        title="Reset all data?"
        message="This permanently deletes your settings, categories, transactions and everything else stored in this browser. It cannot be undone."
        confirmLabel="Yes, delete everything"
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          setConfirmReset(false)
          resetAll()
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
                className={cx('aspect-square rounded-xl text-xl transition', emoji === e ? 'bg-emerald-100 ring-2 ring-emerald-500 dark:bg-emerald-500/20' : 'hover:bg-slate-100 dark:hover:bg-slate-800')}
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
