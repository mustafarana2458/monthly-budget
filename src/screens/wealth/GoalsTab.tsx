import { CalendarDays, PiggyBank } from 'lucide-react'
import { useState } from 'react'
import { AnimatedMoney } from '../../components/AnimatedMoney'
import { Button, Card, Field, Input, MoneyInput, Sheet, cx } from '../../components/ui'
import { CheckRow, DateInput, EmptyState, FormActions, ItemActions, MethodPicker, ProgressBar, TabHeader, useActionWithUndo, useDeleteWithUndo } from '../../components/wealthUi'
import { celebrate } from '../../lib/confetti'
import { formatMoney } from '../../lib/currency'
import { parseISODate, todayISO } from '../../lib/dates'
import { uid } from '../../lib/id'
import type { PaymentMethod, SavingsGoal } from '../../lib/types'
import { addToGoal } from '../../lib/wealth'
import { useApp } from '../../store/AppStore'

const GOAL_EMOJIS = ['🛟', '🏠', '🚗', '✈️', '💍', '🎓', '👶', '🕋', '💻', '📱', '🏍️', '🎁']

function monthsUntil(deadline: string): number {
  const now = new Date()
  const d = parseISODate(deadline)
  return (d.getFullYear() - now.getFullYear()) * 12 + (d.getMonth() - now.getMonth())
}

export function GoalsTab() {
  const { data } = useApp()
  const [editing, setEditing] = useState<SavingsGoal | 'new' | null>(null)
  const [adding, setAdding] = useState<SavingsGoal | null>(null)
  const del = useDeleteWithUndo('goals')
  const goals = [...data.goals].sort((a, b) => (a.builtIn ? -1 : b.builtIn ? 1 : 0))
  const totalSaved = goals.reduce((s, g) => s + g.saved, 0)
  const totalTarget = goals.reduce((s, g) => s + g.target, 0)

  return (
    <div className="space-y-4">
      <TabHeader title="Savings goals" subtitle="Give your savings a purpose and watch them grow." addLabel="New goal" onAdd={() => setEditing('new')} />

      {totalTarget > 0 && (
        <Card className="p-4">
          <div className="flex items-baseline justify-between text-sm">
            <span className="text-slate-500 dark:text-slate-400">All goals</span>
            <span>
              <AnimatedMoney value={totalSaved} className="font-bold text-slate-900 dark:text-white" />
              <span className="text-slate-400"> / {formatMoney(totalTarget, data.settings.currency)}</span>
            </span>
          </div>
          <ProgressBar pct={totalSaved / totalTarget} className="mt-2" />
        </Card>
      )}

      {goals.length === 0 ? (
        <EmptyState emoji="🎯" title="No goals yet" text="Create a goal like a new phone or Hajj fund." actionLabel="New goal" onAction={() => setEditing('new')} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {goals.map((g) => (
            <GoalCard key={g.id} goal={g} onEdit={() => setEditing(g)} onAdd={() => setAdding(g)} onDelete={g.builtIn ? undefined : () => del(g.id, g.name)} />
          ))}
        </div>
      )}

      <p className="text-xs text-slate-400 dark:text-slate-500">
        Goal balances track progress. Your net worth counts the money itself through Saving transactions, so it is never counted twice.
      </p>

      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'New goal' : 'Edit goal'}>
        {editing && <GoalForm key={editing === 'new' ? 'new' : editing.id} goal={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      </Sheet>
      <Sheet open={!!adding} onClose={() => setAdding(null)} title={`Add money · ${adding?.name ?? ''}`}>
        {adding && <AddMoneyForm key={adding.id} goal={adding} onDone={() => setAdding(null)} />}
      </Sheet>
    </div>
  )
}

function GoalCard({ goal: g, onEdit, onAdd, onDelete }: { goal: SavingsGoal; onEdit: () => void; onAdd: () => void; onDelete?: () => void }) {
  const currency = useApp().data.settings.currency
  const pct = g.target > 0 ? g.saved / g.target : 0
  const done = g.target > 0 && g.saved >= g.target
  const remaining = Math.max(0, g.target - g.saved)
  const months = g.deadline ? monthsUntil(g.deadline) : null
  const perMonth = months !== null && months > 0 && !done ? remaining / months : null

  return (
    <Card className={cx('flex flex-col', done && 'ring-2 ring-emerald-500/60')}>
      <div className="flex items-start gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-2xl dark:bg-emerald-500/10">{g.emoji}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold text-slate-900 dark:text-white">{g.name}</p>
          <p className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
            {g.builtIn ? (
              'Built-in · target set in Settings'
            ) : g.deadline ? (
              <>
                <CalendarDays size={12} /> by {parseISODate(g.deadline).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}
                {months !== null && months <= 0 && !done && <span className="font-semibold text-rose-500"> · deadline passed</span>}
              </>
            ) : (
              'No deadline'
            )}
          </p>
        </div>
        <ItemActions onEdit={onEdit} onDelete={onDelete} name={g.name} />
      </div>

      <div className="mt-4 flex items-baseline justify-between">
        <AnimatedMoney value={g.saved} className="text-2xl font-bold text-slate-900 dark:text-white" />
        <span className="text-sm text-slate-500 dark:text-slate-400">{g.target > 0 ? `of ${formatMoney(g.target, currency)}` : 'no target yet'}</span>
      </div>
      <ProgressBar pct={pct} color={done ? '#10b981' : '#3b82f6'} className="mt-2" />
      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
        {done
          ? '🎉 Goal reached!'
          : g.target > 0
            ? `${Math.round(pct * 100)}% · ${formatMoney(remaining, currency)} to go${perMonth ? ` · save ${formatMoney(Math.ceil(perMonth), currency)}/month to make it` : ''}`
            : g.builtIn
              ? 'Set an emergency fund target (edit or Settings).'
              : 'Set a target to track progress.'}
      </p>
      <div className="mt-auto pt-4">
        <Button variant="secondary" className="w-full" onClick={onAdd}>
          <PiggyBank size={16} /> Add money
        </Button>
      </div>
    </Card>
  )
}

function GoalForm({ goal, onDone }: { goal: SavingsGoal | null; onDone: () => void }) {
  const { data, saveItem, updateSettings } = useApp()
  const currency = data.settings.currency
  const [name, setName] = useState(goal?.name ?? '')
  const [emoji, setEmoji] = useState(goal?.emoji ?? '🎯')
  const [target, setTarget] = useState(goal?.target ?? 0)
  const [saved, setSaved] = useState(goal?.saved ?? 0)
  const [deadline, setDeadline] = useState(goal?.deadline ?? '')
  const builtIn = goal?.builtIn === 'emergency'
  const valid = name.trim().length > 0 && target >= 0

  const submit = () => {
    if (!valid) return
    if (builtIn) updateSettings({ emergencyFundTarget: target })
    saveItem('goals', {
      ...(goal ?? { id: uid() }),
      name: builtIn ? goal!.name : name.trim(),
      emoji,
      target,
      saved,
      deadline: deadline || null,
    } as SavingsGoal)
    onDone()
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      {!builtIn && (
        <Field label="Goal name">
          <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="e.g. New laptop" />
        </Field>
      )}
      <div>
        <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Emoji</span>
        <div className="flex flex-wrap gap-1">
          {GOAL_EMOJIS.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => setEmoji(e)}
              className={cx('h-10 w-10 rounded-xl text-xl', emoji === e ? 'bg-emerald-100 ring-2 ring-emerald-500 dark:bg-emerald-500/20' : 'hover:bg-slate-100 dark:hover:bg-slate-800')}
            >
              {e}
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Target" hint={builtIn ? 'Also updates Settings.' : undefined}>
          <MoneyInput value={target} onChange={setTarget} currency={currency} />
        </Field>
        <Field label="Saved so far">
          <MoneyInput value={saved} onChange={setSaved} currency={currency} />
        </Field>
      </div>
      <Field label="Deadline (optional)">
        <div className="flex gap-2">
          <DateInput value={deadline} onChange={setDeadline} />
          {deadline && (
            <Button variant="ghost" onClick={() => setDeadline('')}>
              Clear
            </Button>
          )}
        </div>
      </Field>
      <FormActions onCancel={onDone} submitLabel={goal ? 'Save goal' : 'Create goal'} disabled={!valid} />
    </form>
  )
}

function AddMoneyForm({ goal, onDone }: { goal: SavingsGoal; onDone: () => void }) {
  const { data } = useApp()
  const act = useActionWithUndo()
  const currency = data.settings.currency
  const [amount, setAmount] = useState(0)
  const [logTx, setLogTx] = useState(true)
  const [method, setMethod] = useState<PaymentMethod>(data.meta.lastMethod)

  const submit = () => {
    if (amount <= 0) return
    const wasDone = goal.target > 0 && goal.saved >= goal.target
    act(
      'goals',
      (d) => addToGoal(d, goal.id, amount, logTx, method),
      <>
        Added <b>{formatMoney(amount, currency)}</b> to {goal.name}
      </>,
      (next) => {
        const g = next.goals.find((x) => x.id === goal.id)
        if (!wasDone && g && g.target > 0 && g.saved >= g.target) celebrate()
      },
    )
    onDone()
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <MoneyInput big autoFocus value={amount} onChange={setAmount} currency={currency} />
      <CheckRow checked={logTx} onChange={setLogTx} label="Log as a Saving transaction" hint={`Moves the money out of spending cash on ${todayISO()}. Turn off if it was already logged.`} />
      {logTx && <MethodPicker value={method} onChange={setMethod} />}
      <FormActions onCancel={onDone} submitLabel={amount > 0 ? `Add ${formatMoney(amount, currency)}` : 'Enter an amount'} disabled={amount <= 0} />
    </form>
  )
}

