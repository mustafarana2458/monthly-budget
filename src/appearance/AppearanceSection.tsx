// Settings → Appearance: theme, ready-made themes, accent, font size, corners, reduce motion,
// with a live preview. Changes apply instantly everywhere and sync with the account.
import { motion } from 'framer-motion'
import { Check, Monitor, Moon, Palette, Plus, Sun, Wallet } from 'lucide-react'
import type { ReactNode } from 'react'
import { Card, Segmented, cx } from '../components/ui'
import { formatMoney } from '../lib/currency'
import type { ThemeMode } from '../lib/types'
import { useApp } from '../store/AppStore'
import { ACCENTS, PRESETS, contrastRatio, normalizeAppearance, readableOn, type Appearance, type Corners, type FontSize, type ThemePreset } from './model'

export function AppearanceSection() {
  const { data, updateSettings } = useApp()
  const s = data.settings
  const a = normalizeAppearance(s.appearance)
  const set = (patch: Partial<Appearance>) => updateSettings({ appearance: { ...a, ...patch } })

  const pickPreset = (p: ThemePreset) => {
    updateSettings({ appearance: { ...a, preset: p.id, accent: p.accent, tint: p.tint }, ...(p.forceDark ? { theme: 'dark' as ThemeMode } : {}) })
  }
  const isPresetAccent = ACCENTS.some((c) => c.color === a.accent)

  return (
    <Card>
      <h2 className="text-base font-bold text-slate-900 dark:text-white">Appearance</h2>
      <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">Make Paisa yours. Saved to your account, so every device matches.</p>

      <Preview a={a} currency={s.currency} />

      <Group title="Theme">
        <Segmented<ThemeMode>
          value={s.theme}
          onChange={(theme) => updateSettings({ theme })}
          options={[
            { value: 'light', label: <><Sun size={16} /> Light</> },
            { value: 'dark', label: <><Moon size={16} /> Dark</> },
            { value: 'system', label: <><Monitor size={16} /> System</> },
          ]}
        />
      </Group>

      <Group title="Ready-made themes">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {PRESETS.map((p) => {
            const active = a.preset === p.id && a.accent === p.accent && a.tint === p.tint
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => pickPreset(p)}
                aria-pressed={active}
                className={cx(
                  'relative overflow-hidden rounded-2xl p-2 text-left ring-2 transition active:scale-[0.98]',
                  active ? 'ring-accent-500' : 'ring-slate-200 hover:ring-slate-300 dark:ring-slate-700 dark:hover:ring-slate-600',
                )}
              >
                <span className="flex h-14 overflow-hidden rounded-xl">
                  <span className="flex-1" style={{ background: p.swatch[0] }} />
                  <span className="flex-1" style={{ background: p.swatch[1] }} />
                  <span className="flex w-6 items-center justify-center" style={{ background: p.accent }} />
                </span>
                <span className="mt-2 block text-sm font-semibold text-slate-900 dark:text-white">{p.name}</span>
                <span className="block text-xs leading-snug text-slate-500 dark:text-slate-400">{p.description}</span>
                {active && (
                  <span className="absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full bg-accent-600 text-on-accent">
                    <Check size={12} strokeWidth={3} />
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </Group>

      <Group title="Accent color" hint="Buttons, highlights, the active tab, chart highlights and the + button.">
        <div className="flex flex-wrap gap-2.5">
          {ACCENTS.map((c) => (
            <Swatch key={c.color} color={c.color} label={c.name} active={a.accent === c.color} onClick={() => set({ accent: c.color, preset: 'custom' })} />
          ))}
          <label
            title="Custom color"
            className={cx(
              'relative flex h-10 w-10 cursor-pointer items-center justify-center rounded-full ring-2 ring-offset-2 ring-offset-white transition dark:ring-offset-slate-900',
              !isPresetAccent ? 'ring-slate-900 dark:ring-white' : 'ring-transparent',
            )}
            style={{ background: isPresetAccent ? 'conic-gradient(#ef4444,#f59e0b,#22c55e,#06b6d4,#3b82f6,#a855f7,#ef4444)' : a.accent }}
          >
            {isPresetAccent ? <Plus size={18} className="text-white drop-shadow" /> : <Palette size={16} style={{ color: readableOn(a.accent) }} />}
            <input
              type="color"
              value={a.accent}
              onChange={(e) => set({ accent: e.target.value.toLowerCase(), preset: 'custom' })}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              aria-label="Pick a custom accent color"
            />
          </label>
        </div>
        <ContrastNote accent={a.accent} />
      </Group>

      <div className="grid gap-5 sm:grid-cols-2">
        <Group title="Font size">
          <Segmented<FontSize>
            value={a.fontSize}
            onChange={(fontSize) => set({ fontSize })}
            options={[
              { value: 'small', label: <span className="text-xs">Small</span> },
              { value: 'default', label: 'Default' },
              { value: 'large', label: <span className="text-base">Large</span> },
            ]}
          />
        </Group>
        <Group title="Corner style">
          <Segmented<Corners>
            value={a.corners}
            onChange={(corners) => set({ corners })}
            options={[
              { value: 'rounded', label: <><CornerIcon r={7} /> Rounded</> },
              { value: 'soft', label: <><CornerIcon r={3.5} /> Soft</> },
              { value: 'sharp', label: <><CornerIcon r={1} /> Sharp</> },
            ]}
          />
        </Group>
      </div>

      <Group title="Motion">
        <label className="flex cursor-pointer items-center justify-between gap-4 rounded-2xl bg-slate-50 p-3 dark:bg-slate-800/60">
          <span>
            <span className="block text-sm font-medium text-slate-800 dark:text-slate-100">Reduce motion</span>
            <span className="block text-xs text-slate-500 dark:text-slate-400">Turns off big animations, counting numbers and confetti.</span>
          </span>
          <Switch checked={a.reduceMotion} onChange={(reduceMotion) => set({ reduceMotion })} />
        </label>
      </Group>
    </Card>
  )
}

function Group({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <div className="mt-5">
      <p className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-300">{title}</p>
      {children}
      {hint && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
    </div>
  )
}

function Swatch({ color, label, active, onClick }: { color: string; label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      className={cx(
        'flex h-10 w-10 items-center justify-center rounded-full ring-2 ring-offset-2 ring-offset-white transition active:scale-90 dark:ring-offset-slate-900',
        active ? 'ring-slate-900 dark:ring-white' : 'ring-transparent hover:scale-110',
      )}
      style={{ background: color }}
    >
      {active && <Check size={18} strokeWidth={3} style={{ color: readableOn(color) }} />}
    </button>
  )
}

function ContrastNote({ accent }: { accent: string }) {
  const fg = readableOn(accent)
  const ratio = contrastRatio(accent, fg)
  return (
    <p className="mt-3 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
      <span className="inline-flex h-6 items-center rounded-lg px-2 font-bold" style={{ background: accent, color: fg }}>
        Aa
      </span>
      Text on this color uses {fg === '#ffffff' ? 'white' : 'black'} automatically ({ratio.toFixed(1)}:1 contrast
      {ratio < 4.5 ? ', fine for buttons; a deeper shade reads even better' : ''}).
    </p>
  )
}

function CornerIcon({ r }: { r: number }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
      <path d={`M1 13 V${1 + r} Q1 1 ${1 + r} 1 H13`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

function Switch({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cx('relative h-7 w-12 shrink-0 rounded-full transition-colors', checked ? 'bg-accent-600' : 'bg-slate-300 dark:bg-slate-600')}
    >
      <motion.span
        layout
        transition={{ type: 'spring', bounce: 0.3, duration: 0.3 }}
        className={cx('absolute top-1 h-5 w-5 rounded-full bg-white shadow', checked ? 'right-1' : 'left-1')}
      />
    </button>
  )
}

/** A tiny version of the app that follows the live settings. */
function Preview({ a, currency }: { a: Appearance; currency: string }) {
  return (
    <div className="mt-4 overflow-hidden rounded-3xl bg-slate-50 p-3 ring-1 ring-slate-900/5 dark:bg-slate-950 dark:ring-white/10" aria-label="Preview">
      <div className="flex items-center justify-between px-1">
        <span className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent-600 text-on-accent">
            <Wallet size={14} />
          </span>
          Paisa
        </span>
        <span className="rounded-full bg-accent-50 px-2 py-0.5 text-[11px] font-semibold text-accent-700 dark:bg-accent-500/10 dark:text-accent-300">Synced</span>
      </div>
      <div className="mt-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5 dark:bg-slate-900 dark:ring-white/10">
        <p className="text-xs text-slate-500 dark:text-slate-400">Left to spend this month</p>
        <p className="text-2xl font-bold text-slate-900 dark:text-white">{formatMoney(48250, currency)}</p>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <motion.div className="h-full rounded-full bg-accent-500" initial={{ width: '20%' }} animate={{ width: '62%' }} transition={{ duration: a.reduceMotion ? 0 : 0.8 }} />
        </div>
        <div className="mt-4 flex items-center gap-2">
          <span className="rounded-2xl bg-accent-600 px-3 py-2 text-xs font-semibold text-on-accent">Add expense</span>
          <span className="rounded-2xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">Budget</span>
          <span className="ml-auto flex h-9 w-9 items-center justify-center rounded-full bg-accent-600 text-on-accent shadow-lg shadow-accent-600/30">
            <Plus size={18} strokeWidth={2.5} />
          </span>
        </div>
      </div>
      <div className="mt-3 flex justify-around rounded-2xl bg-white py-2 text-[11px] font-semibold dark:bg-slate-900">
        <span className="text-accent-600 dark:text-accent-400">Home</span>
        <span className="text-slate-500 dark:text-slate-400">Activity</span>
        <span className="text-slate-500 dark:text-slate-400">Budget</span>
        <span className="text-slate-500 dark:text-slate-400">Wealth</span>
      </div>
    </div>
  )
}
