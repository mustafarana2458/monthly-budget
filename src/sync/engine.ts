// Background sync between this device's copy (localStorage) and the account on the server.
//
// We remember a fingerprint of every record as last seen in sync ("shadow"). When the data
// changes, records whose fingerprint differs are marked dirty with the time of the change.
// A sync pulls what changed on the server since our cursor (newer wins, per record), then
// pushes the dirty records. Deletes travel as tombstones. Last write wins by updatedAt.
import { ApiError, api } from '../account/api'
import { loadJSON, saveJSON } from '../lib/storage'
import type { AppData } from '../lib/types'
import { applyChanges, hash, splitKey, toRecords, type RecordKey, type RemoteChange } from './records'

export const SYNC_KEY = 'paisa:sync'

/** [fingerprint ('' = deleted), changedAt ms, dirty 1/0] */
type ShadowEntry = [string, number, 0 | 1]

interface SyncState {
  userId: string
  cursor: number
  shadow: Record<RecordKey, ShadowEntry>
}

export type SyncStatus = 'synced' | 'syncing' | 'offline' | 'error'

export function loadSyncState(): SyncState | null {
  const s = loadJSON<SyncState>(SYNC_KEY)
  return s && typeof s.userId === 'string' && typeof s.cursor === 'number' && s.shadow ? s : null
}

const PUSH_CHUNK = 1000

export class SyncEngine {
  private state: SyncState | null = null
  /** False until the first pull of a fresh device is done; changes are not tracked before then. */
  private tracking = false
  private running: Promise<void> | null = null
  private again = false
  status: SyncStatus = 'synced'
  pending = 0
  lastSyncedAt: number | null = null

  constructor(
    private getData: () => AppData,
    private setData: (d: AppData) => void,
    private onChange: () => void,
    private onUnauthorized: () => void,
  ) {}

  get userId() {
    return this.state?.userId ?? null
  }

  /** Continue where this device left off (same account as before). */
  resume(state: SyncState) {
    this.state = state
    this.tracking = true
    this.scan(this.getData())
  }

  /** Fresh start for this account: take everything from the server, keep nothing local. */
  startFresh(userId: string) {
    this.state = { userId, cursor: 0, shadow: {} }
    this.tracking = false
    this.save()
  }

  /** Send everything on this device to the account (merging with what is already there). */
  startUpload(userId: string) {
    this.state = { userId, cursor: 0, shadow: {} }
    this.tracking = true
    this.scan(this.getData())
  }

  stop() {
    this.state = null
    this.tracking = false
    this.pending = 0
    this.status = 'synced'
  }

  /** Mark records that differ from the last synced version. Cheap; call on every data change. */
  scan(data: AppData) {
    const st = this.state
    if (!st || !this.tracking) return
    const now = Date.now()
    const recs = toRecords(data)
    let changed = false
    for (const [k, v] of recs) {
      const h = hash(v)
      const e = st.shadow[k]
      if (!e || e[0] !== h) {
        st.shadow[k] = [h, now, 1]
        changed = true
      }
    }
    for (const k of Object.keys(st.shadow)) {
      if (!recs.has(k) && st.shadow[k][0] !== '') {
        st.shadow[k] = ['', now, 1]
        changed = true
      }
    }
    if (changed) this.save()
  }

  /** Pull then push. Concurrent calls are merged into one follow-up run. */
  sync(): Promise<void> {
    if (this.running) {
      this.again = true
      return this.running
    }
    this.running = (async () => {
      do {
        this.again = false
        await this.once()
      } while (this.again && this.state)
    })().finally(() => {
      this.running = null
    })
    return this.running
  }

  private async once() {
    const st = this.state
    if (!st) return
    if (!navigator.onLine) {
      this.setStatus('offline')
      return
    }
    this.setStatus('syncing')
    try {
      await this.pull(st)
      if (this.state !== st) return
      if (!this.tracking) {
        this.tracking = true
        this.scan(this.getData())
      }
      await this.push(st)
      this.lastSyncedAt = Date.now()
      this.setStatus('synced')
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        this.setStatus('offline')
        this.onUnauthorized()
        return
      }
      console.warn('[sync]', err)
      this.setStatus(err instanceof ApiError && err.offline ? 'offline' : 'error')
      throw err
    }
  }

  private async pull(st: SyncState) {
    const incoming: RemoteChange[] = []
    let cursor = st.cursor
    for (;;) {
      const page = await api<{ changes: RemoteChange[]; cursor: number; more: boolean }>(`/api/sync?since=${cursor}`)
      if (this.state !== st) return
      for (const c of page.changes) {
        const k = `${c.collection}/${c.id}`
        const e = st.shadow[k]
        // Our own unsent change is newer: keep it, it will be pushed.
        if (e && e[2] === 1 && e[1] > c.updatedAt) continue
        incoming.push(c)
        if (c.deleted) delete st.shadow[k]
        else st.shadow[k] = [hash(c.data), c.updatedAt, 0]
      }
      cursor = page.cursor
      if (!page.more) break
    }
    if (incoming.length) this.setData(applyChanges(this.getData(), incoming))
    st.cursor = cursor
    this.save()
  }

  private async push(st: SyncState) {
    const dirty = Object.entries(st.shadow).filter(([, e]) => e[2] === 1)
    if (!dirty.length) return
    const recs = toRecords(this.getData())
    for (let i = 0; i < dirty.length; i += PUSH_CHUNK) {
      const chunk = dirty.slice(i, i + PUSH_CHUNK)
      const changes = chunk.map(([k, [h, t]]) => {
        const { collection, id } = splitKey(k)
        const data = h === '' ? undefined : recs.get(k)
        return { collection, id, updatedAt: t, deleted: h === '' || data === undefined, data }
      })
      await api('/api/sync', { body: { changes } })
      if (this.state !== st) return
      for (const [k, [h, t]] of chunk) {
        const now = st.shadow[k]
        if (!now || now[0] !== h || now[1] !== t) continue // changed again meanwhile
        if (h === '') delete st.shadow[k]
        else now[2] = 0
      }
      this.save()
    }
  }

  private save() {
    if (!this.state) return
    saveJSON(SYNC_KEY, this.state)
    const p = Object.values(this.state.shadow).reduce((n, e) => n + e[2], 0)
    if (p !== this.pending) {
      this.pending = p
      this.onChange()
    }
  }

  private setStatus(s: SyncStatus) {
    if (s === this.status) return
    this.status = s
    this.onChange()
  }
}
