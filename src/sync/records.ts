// How AppData is split into records for the server, and put back together.
// Each list item is its own record (so two devices can edit different items without clashing).
// Buckets and categories are one record each, because their order matters.
import { createInitialData } from '../lib/defaults'
import { migrate } from '../lib/storage'
import type { AppData } from '../lib/types'

export const LIST_COLLECTIONS = ['transactions', 'recurring', 'goals', 'investments', 'loans', 'installments', 'committees', 'insurance', 'assets'] as const
type ListKey = (typeof LIST_COLLECTIONS)[number]
const isList = (c: string): c is ListKey => (LIST_COLLECTIONS as readonly string[]).includes(c)

export type RecordKey = string // "collection/id"
export const keyOf = (collection: string, id: string) => `${collection}/${id}`
export const splitKey = (k: RecordKey) => {
  const i = k.indexOf('/')
  return { collection: k.slice(0, i), id: k.slice(i + 1) }
}

export function toRecords(d: AppData): Map<RecordKey, unknown> {
  const m = new Map<RecordKey, unknown>()
  m.set(keyOf('settings', 'settings'), d.settings)
  m.set(keyOf('meta', 'meta'), d.meta)
  m.set(keyOf('buckets', 'all'), d.buckets)
  m.set(keyOf('categories', 'all'), d.categories)
  for (const [month, limits] of Object.entries(d.monthlyLimits)) m.set(keyOf('monthlyLimits', month), limits)
  for (const c of LIST_COLLECTIONS) for (const item of d[c] as { id: string }[]) m.set(keyOf(c, item.id), item)
  return m
}

export interface RemoteChange {
  collection: string
  id: string
  data: unknown
  deleted: boolean
  updatedAt: number
}

/** Applies server records to a data set. Order of list items is kept; new ones are appended. */
export function applyChanges(base: AppData, changes: RemoteChange[]): AppData {
  const fresh = createInitialData()
  const d: AppData = { ...base, monthlyLimits: { ...base.monthlyLimits } }
  const lists = new Map<ListKey, Map<string, unknown>>()
  const list = (c: ListKey) => {
    let l = lists.get(c)
    if (!l) {
      l = new Map((d[c] as { id: string }[]).map((x) => [x.id, x]))
      lists.set(c, l)
    }
    return l
  }
  for (const ch of changes) {
    const v = ch.deleted ? null : ch.data
    switch (ch.collection) {
      case 'settings':
        d.settings = (v as AppData['settings']) ?? fresh.settings
        break
      case 'meta':
        d.meta = (v as AppData['meta']) ?? fresh.meta
        break
      case 'buckets':
        d.buckets = (v as AppData['buckets']) ?? fresh.buckets
        break
      case 'categories':
        d.categories = (v as AppData['categories']) ?? fresh.categories
        break
      case 'monthlyLimits':
        if (v) d.monthlyLimits[ch.id] = v as Record<string, number>
        else delete d.monthlyLimits[ch.id]
        break
      default:
        if (!isList(ch.collection)) break
        if (v) list(ch.collection).set(ch.id, v)
        else list(ch.collection).delete(ch.id)
    }
  }
  for (const [c, l] of lists) (d as unknown as Record<string, unknown>)[c] = [...l.values()]
  // Fill defaults / bring other versions up to date.
  return migrate(d)
}

// ---------- Stable hashing ----------

/** JSON with sorted keys, so the same record always gives the same text. */
export function stableStringify(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null'
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(',')}]`
  const o = v as Record<string, unknown>
  return `{${Object.keys(o)
    .filter((k) => o[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${stableStringify(o[k])}`)
    .join(',')}}`
}

/** cyrb53: fast 53-bit string hash. Only used to notice changes, not for security. */
export function hash(v: unknown): string {
  const str = stableStringify(v)
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}
