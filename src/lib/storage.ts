// The only module that touches localStorage. Every read/write is wrapped in try/catch
// so a full, blocked or corrupted storage never crashes the app.

import { committeeDefaultEnd, committeeDueDay } from './calc'
import { DATA_VERSION, DEFAULT_CATEGORIES, DEFAULT_INCOME_CATEGORIES, GYM_CATEGORY_ID, createInitialData, emergencyGoal } from './defaults'
import { normalizeAppearance } from '../appearance/model'
import type { AppData, Category, Committee } from './types'

export const STORAGE_KEY = 'paisa:data'
/** Copies of local data kept when a user chooses "Start fresh" after signing in. Never cleared automatically. */
export const BACKUP_KEY_PREFIX = 'paisa:backup:'

export type LoadResult =
  | { status: 'ok'; data: AppData }
  | { status: 'empty' }
  | { status: 'corrupt'; backupKey: string | null }
  | { status: 'unavailable' }

export function loadData(): LoadResult {
  let raw: string | null
  try {
    raw = localStorage.getItem(STORAGE_KEY)
  } catch (err) {
    console.error('[storage] localStorage is not available', err)
    return { status: 'unavailable' }
  }
  if (!raw) return { status: 'empty' }

  try {
    return { status: 'ok', data: migrate(JSON.parse(raw)) }
  } catch (err) {
    console.error('[storage] saved data could not be read', err)
    // Keep the unreadable copy so it is never silently overwritten.
    const backupKey = `${STORAGE_KEY}:corrupt:${Date.now()}`
    try {
      localStorage.setItem(backupKey, raw)
      return { status: 'corrupt', backupKey }
    } catch {
      return { status: 'corrupt', backupKey: null }
    }
  }
}

export function saveData(data: AppData): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
    return true
  } catch (err) {
    console.error('[storage] could not save data', err)
    return false
  }
}

/** Removes the app data and everything else Paisa keeps on this device (lock, reminder log, sync state). */
export function clearData(keep: string[] = []): boolean {
  try {
    const keys: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k && k.startsWith('paisa:') && !k.startsWith(`${STORAGE_KEY}:corrupt:`) && !k.startsWith(BACKUP_KEY_PREFIX) && !keep.includes(k)) keys.push(k)
    }
    keys.forEach((k) => localStorage.removeItem(k))
    return true
  } catch (err) {
    console.error('[storage] could not clear data', err)
    return false
  }
}

/** Small side records (lock settings, reminder log) under their own keys. */
export function loadJSON<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch (err) {
    console.error(`[storage] could not read ${key}`, err)
    return null
  }
}

export function saveJSON(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch (err) {
    console.error(`[storage] could not save ${key}`, err)
    return false
  }
}

export function removeKey(key: string) {
  try {
    localStorage.removeItem(key)
  } catch {
    /* ignore */
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const arr = <T>(v: unknown, fallback: T[]): T[] => (Array.isArray(v) ? (v as T[]) : fallback)

/**
 * Bring any saved shape up to the current DATA_VERSION. Missing fields are filled from
 * defaults so older saves (and hand-edited backups) keep working. Add a step here for
 * every future version bump.
 */
export function migrate(input: unknown): AppData {
  if (!isObj(input)) throw new Error('Saved data is not an object')
  const base = createInitialData()
  const version = typeof input.version === 'number' ? input.version : 0

  // v0 -> v1: no structural changes, just fill defaults below.
  // v1 -> v2: categories gain a "kind" (expense/income) and default income categories are added.
  let categories = arr<Category>(input.categories, base.categories).map((c) => ({ ...c, kind: c.kind ?? 'expense' }))
  if (version < 2 && !categories.some((c) => c.kind === 'income')) {
    const ids = new Set(categories.map((c) => c.id))
    categories = [...categories, ...DEFAULT_INCOME_CATEGORIES.filter((c) => !ids.has(c.id)).map((c) => ({ ...c }))]
  }

  // v2 -> v3: new default "Gym / Fitness" category (skipped if the user already made one),
  // committees gain a payment due day and an end date, and an Insurance register is added.
  if (version < 3 && !categories.some((c) => c.id === GYM_CATEGORY_ID || (c.kind === 'expense' && /\bgym\b/i.test(c.name)))) {
    const gym = DEFAULT_CATEGORIES.find((c) => c.id === GYM_CATEGORY_ID)
    if (gym) categories = [...categories, { ...gym }]
  }
  const committees = arr<Committee>(input.committees, []).map((c) => {
    if (!isObj(c)) return c
    const dueDay = committeeDueDay(c)
    return { ...c, dueDay, endDate: c.endDate || (c.startDate ? committeeDefaultEnd({ ...c, dueDay }) : '') }
  })

  // v3 -> v4: settings gain an appearance object (accent, theme preset, font size, corners, motion).
  const merged = { ...base.settings, ...(isObj(input.settings) ? input.settings : {}) }
  const settings = { ...merged, appearance: normalizeAppearance(merged.appearance) }
  const goals = arr(input.goals, base.goals)
  const hasEmergency = goals.some((g) => isObj(g) && (g as { builtIn?: string }).builtIn === 'emergency')

  return {
    version: DATA_VERSION,
    settings,
    buckets: arr(input.buckets, base.buckets),
    categories,
    monthlyLimits: isObj(input.monthlyLimits) ? (input.monthlyLimits as AppData['monthlyLimits']) : {},
    transactions: arr(input.transactions, []),
    recurring: arr(input.recurring, []),
    goals: hasEmergency ? goals : [emergencyGoal(settings.emergencyFundTarget), ...goals],
    investments: arr(input.investments, []),
    loans: arr(input.loans, []),
    installments: arr(input.installments, []),
    committees,
    insurance: arr(input.insurance, []),
    assets: arr(input.assets, []),
    meta: { ...base.meta, ...(isObj(input.meta) ? input.meta : {}) },
  }
}

/** Copies saved by "Start fresh" after signing in, newest first. */
export function listLocalBackups(): { key: string; savedAt: string; data: unknown }[] {
  const out: { key: string; savedAt: string; data: unknown }[] = []
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (!k?.startsWith(BACKUP_KEY_PREFIX)) continue
      const data = loadJSON<unknown>(k)
      if (data) out.push({ key: k, savedAt: k.slice(BACKUP_KEY_PREFIX.length), data })
    }
  } catch {
    /* storage unavailable */
  }
  return out.sort((a, b) => b.savedAt.localeCompare(a.savedAt))
}

// ---------- Backup / restore (JSON file) ----------

const BACKUP_APP = 'paisa'

/** The backup file's contents: the full data set plus a small header. */
export function backupJSON(data: AppData): string {
  return JSON.stringify({ app: BACKUP_APP, exportedAt: new Date().toISOString(), data }, null, 2)
}

export interface ParsedBackup {
  data: AppData
  exportedAt: string | null
}

/**
 * Read a backup file's text. Accepts the wrapped format written by backupJSON and a bare
 * AppData object (older or hand-edited files). Throws a readable error if it isn't a Paisa backup.
 */
export function parseBackup(text: string): ParsedBackup {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('This file is not valid JSON.')
  }
  const wrapped = isObj(parsed) && parsed.app === BACKUP_APP && isObj(parsed.data)
  const raw = wrapped ? (parsed as { data: unknown }).data : parsed
  if (!isObj(raw) || !isObj(raw.settings) || !Array.isArray(raw.transactions)) {
    throw new Error("This doesn't look like a Paisa backup.")
  }
  const data = migrate(raw)
  const exportedAt = wrapped && typeof (parsed as { exportedAt?: unknown }).exportedAt === 'string' ? (parsed as { exportedAt: string }).exportedAt : null
  return { data: { ...data, settings: { ...data.settings, onboarded: true } }, exportedAt }
}
