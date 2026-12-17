// Appearance: accent color, ready-made themes, font size, corners and motion.
// Everything is applied as CSS variables / attributes on <html>, so every screen follows.

export type FontSize = 'small' | 'default' | 'large'
export type Corners = 'rounded' | 'soft' | 'sharp'
export type Tint = 'slate' | 'ocean' | 'sunset' | 'midnight' | 'rose'
export type PresetId = 'emerald' | 'ocean' | 'sunset' | 'midnight' | 'rose'

export interface Appearance {
  /** The ready-made theme last picked; 'custom' once the accent or tint is changed by hand. */
  preset: PresetId | 'custom'
  accent: string // #rrggbb
  tint: Tint
  fontSize: FontSize
  corners: Corners
  reduceMotion: boolean
}

export const DEFAULT_APPEARANCE: Appearance = {
  preset: 'emerald',
  accent: '#059669',
  tint: 'slate',
  fontSize: 'default',
  corners: 'rounded',
  reduceMotion: false,
}

export const ACCENTS: { name: string; color: string }[] = [
  { name: 'Emerald', color: '#059669' },
  { name: 'Teal', color: '#0d9488' },
  { name: 'Cyan', color: '#0891b2' },
  { name: 'Blue', color: '#2563eb' },
  { name: 'Indigo', color: '#4f46e5' },
  { name: 'Violet', color: '#7c3aed' },
  { name: 'Pink', color: '#db2777' },
  { name: 'Red', color: '#dc2626' },
  { name: 'Orange', color: '#ea580c' },
  { name: 'Gold', color: '#ca8a04' },
]

export interface ThemePreset {
  id: PresetId
  name: string
  description: string
  accent: string
  tint: Tint
  /** Midnight switches to dark mode, since true black only shows there. */
  forceDark?: boolean
  /** Swatch colors for the picker: background, card, accent. */
  swatch: [string, string]
}

export const PRESETS: ThemePreset[] = [
  { id: 'emerald', name: 'Emerald', description: 'The classic Paisa green', accent: '#059669', tint: 'slate', swatch: ['#f8fafc', '#0f172a'] },
  { id: 'ocean', name: 'Ocean', description: 'Calm blue with a cool tint', accent: '#0284c7', tint: 'ocean', swatch: ['#f0f7fb', '#0b1a26'] },
  { id: 'sunset', name: 'Sunset', description: 'Warm orange, sandy greys', accent: '#ea580c', tint: 'sunset', swatch: ['#fbf8f5', '#1c1512'] },
  { id: 'midnight', name: 'Midnight', description: 'True black for OLED screens', accent: '#8b5cf6', tint: 'midnight', forceDark: true, swatch: ['#f8fafc', '#000000'] },
  { id: 'rose', name: 'Rose', description: 'Soft pink with a blush tint', accent: '#e11d48', tint: 'rose', swatch: ['#fbf7f8', '#1c1214'] },
]

export const isHex = (s: unknown): s is string => typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s)

/** Fills missing or invalid fields (older saves, synced data from other versions). */
export function normalizeAppearance(a: unknown): Appearance {
  const v = (typeof a === 'object' && a !== null ? a : {}) as Partial<Appearance>
  const pick = <T extends string>(x: unknown, ok: readonly T[], d: T): T => (ok.includes(x as T) ? (x as T) : d)
  return {
    preset: pick(v.preset, ['emerald', 'ocean', 'sunset', 'midnight', 'rose', 'custom'] as const, DEFAULT_APPEARANCE.preset),
    accent: isHex(v.accent) ? v.accent.toLowerCase() : DEFAULT_APPEARANCE.accent,
    tint: pick(v.tint, ['slate', 'ocean', 'sunset', 'midnight', 'rose'] as const, 'slate'),
    fontSize: pick(v.fontSize, ['small', 'default', 'large'] as const, 'default'),
    corners: pick(v.corners, ['rounded', 'soft', 'sharp'] as const, 'rounded'),
    reduceMotion: v.reduceMotion === true,
  }
}

// ---------- Contrast ----------

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]
}

export const contrastRatio = (a: string, b: string) => {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (l1 + 0.05) / (l2 + 0.05)
}

/**
 * Text color for this background. White is preferred while it reaches 3:1, the WCAG level
 * for bold UI text like buttons (keeps the classic white-on-color look for most accents);
 * light colors such as gold or lime get near-black text instead.
 */
export const MIN_ON_ACCENT_CONTRAST = 3
export function readableOn(bg: string): '#ffffff' | '#0b0f19' {
  const white = contrastRatio(bg, '#ffffff')
  return white >= MIN_ON_ACCENT_CONTRAST || white >= contrastRatio(bg, '#0b0f19') ? '#ffffff' : '#0b0f19'
}

// ---------- Applying ----------

/** Sets the CSS variables and <html> attributes for an appearance. */
export function applyAppearance(a: Appearance, dark: boolean) {
  const root = document.documentElement
  root.style.setProperty('--accent', a.accent)
  root.style.setProperty('--accent-fg', readableOn(a.accent))
  root.dataset.tint = a.tint
  root.dataset.font = a.fontSize
  root.dataset.corners = a.corners
  root.classList.toggle('reduce-motion', a.reduceMotion)
  const bar = dark ? (a.tint === 'midnight' ? '#000000' : '#020617') : a.accent
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bar)
  try {
    // Read before React starts (see index.html) so the first paint already has the right colors.
    localStorage.setItem('paisa:appearance', JSON.stringify({ ...a, accentFg: readableOn(a.accent), dark }))
  } catch {
    /* ignore */
  }
}

/** Reduce motion from the setting or the system preference. */
export function prefersReducedMotion(): boolean {
  if (document.documentElement.classList.contains('reduce-motion')) return true
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}
