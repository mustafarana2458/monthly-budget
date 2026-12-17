// Connects the signed-in account, the local data and the sync engine.
// Decides what happens on first sign-in on a device (upload local data / start fresh),
// keeps syncing in the background and exposes sign-out / account-deleted clean-up.
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react'
import { useAuth } from '../account/AuthProvider'
import { createInitialData } from '../lib/defaults'
import { downloadBlob } from '../lib/download'
import { BACKUP_KEY_PREFIX, backupJSON, clearData, saveJSON } from '../lib/storage'
import type { AppData } from '../lib/types'
import { useApp } from '../store/AppStore'
import { SyncEngine, loadSyncState, type SyncStatus } from './engine'

/** idle = signed out; ask = local data found, waiting for Upload / Start fresh; loading = first download. */
export type SyncPhase = 'idle' | 'ask' | 'loading' | 'loadError' | 'ready'

interface SyncCtx {
  phase: SyncPhase
  status: SyncStatus
  pending: number
  lastSyncedAt: number | null
  syncNow: () => void
  /** Answer to "Upload the data on this device to your account?" */
  chooseUpload: () => void
  chooseFresh: () => void
  retryLoad: () => void
  /** Returns the number of unsynced changes if it refused (offline); 0 when signed out. */
  signOut: (opts?: { force?: boolean }) => Promise<number>
  /** After the account was deleted on the server: wipe this device. */
  forgetDevice: () => void
}

const Ctx = createContext<SyncCtx | null>(null)

/** Is there anything on this device worth asking about? */
const hasLocalContent = (d: AppData) => d.settings.onboarded || d.transactions.length > 0

const SCAN_DELAY = 700
const POLL_EVERY = 60_000

export function SyncProvider({ children }: { children: ReactNode }) {
  const { data, replaceData } = useApp()
  const auth = useAuth()
  const [phase, setPhase] = useState<SyncPhase>('idle')
  const [, rerender] = useReducer((n: number) => n + 1, 0)

  const dataRef = useRef(data)
  dataRef.current = data
  const markSignedOut = auth.markSignedOut

  const setData = useCallback(
    (d: AppData) => {
      dataRef.current = d
      replaceData(d)
    },
    [replaceData],
  )

  const engineRef = useRef<SyncEngine | null>(null)
  if (!engineRef.current) {
    engineRef.current = new SyncEngine(
      () => dataRef.current,
      (d) => setData(d),
      () => rerender(),
      () => markSignedOut(),
    )
  }
  const engine = engineRef.current

  const syncNow = useCallback(() => {
    engine.sync().catch(() => {
      /* status already shows it */
    })
  }, [engine])

  const firstLoad = useCallback(() => {
    setPhase('loading')
    engine
      .sync()
      .then(() => setPhase(engine.userId ? 'ready' : 'idle'))
      .catch(() => setPhase('loadError'))
  }, [engine])

  // React to sign-in / sign-out.
  const userId = auth.status === 'signedIn' ? auth.user?.id ?? null : null
  useEffect(() => {
    if (!userId) {
      engine.stop() // the saved state stays, so the same account resumes later
      setPhase('idle')
      return
    }
    if (engine.userId === userId) return
    const saved = loadSyncState()
    if (saved?.userId === userId) {
      engine.resume(saved)
      setPhase('ready')
      syncNow()
    } else if (hasLocalContent(dataRef.current)) {
      setPhase('ask')
    } else {
      setData(createInitialData())
      engine.startFresh(userId)
      firstLoad()
    }
  }, [userId, engine, setData, syncNow, firstLoad])

  // Track local changes and push them shortly after.
  useEffect(() => {
    if (phase !== 'ready') return
    const t = setTimeout(() => {
      engine.scan(data)
      if (engine.pending > 0) syncNow()
    }, SCAN_DELAY)
    return () => clearTimeout(t)
  }, [data, phase, engine, syncNow])

  // Sync again when coming back online, returning to the app, and every minute while open.
  useEffect(() => {
    if (phase !== 'ready') return
    const onVisible = () => document.visibilityState === 'visible' && syncNow()
    const onOffline = () => rerender()
    window.addEventListener('online', syncNow)
    window.addEventListener('offline', onOffline)
    document.addEventListener('visibilitychange', onVisible)
    const iv = setInterval(() => document.visibilityState === 'visible' && syncNow(), POLL_EVERY)
    return () => {
      window.removeEventListener('online', syncNow)
      window.removeEventListener('offline', onOffline)
      document.removeEventListener('visibilitychange', onVisible)
      clearInterval(iv)
    }
  }, [phase, syncNow])

  const chooseUpload = useCallback(() => {
    if (!userId) return
    const d = dataRef.current
    setData({ ...d, settings: { ...d.settings, onboarded: d.settings.onboarded || d.transactions.length > 0 } })
    engine.startUpload(userId)
    firstLoad()
  }, [userId, engine, setData, firstLoad])

  const chooseFresh = useCallback(() => {
    if (!userId) return
    // Never silently delete: keep a copy on the device and hand the user a backup file.
    const d = dataRef.current
    const stamp = new Date().toISOString()
    saveJSON(`${BACKUP_KEY_PREFIX}${stamp}`, d)
    try {
      downloadBlob(new Blob([backupJSON(d)], { type: 'application/json' }), `paisa-backup-before-account-${stamp.slice(0, 10)}.json`)
    } catch {
      /* the copy in storage is still there */
    }
    setData(createInitialData())
    engine.startFresh(userId)
    firstLoad()
  }, [userId, engine, setData, firstLoad])

  const forgetDevice = useCallback(() => {
    engine.stop()
    clearData()
    setData(createInitialData())
    markSignedOut()
  }, [engine, setData, markSignedOut])

  const signOut = useCallback(
    async ({ force = false } = {}) => {
      if (engine.pending > 0 && navigator.onLine) {
        try {
          await engine.sync()
        } catch {
          /* counted below */
        }
      }
      if (engine.pending > 0 && !force) return engine.pending
      engine.stop()
      await auth.endSession()
      // Signing out removes this account's data from the device (it stays in the account).
      clearData()
      setData(createInitialData())
      return 0
    },
    [engine, auth, setData],
  )

  const status: SyncStatus = phase === 'ready' && !navigator.onLine ? 'offline' : engine.status

  const value = useMemo<SyncCtx>(
    () => ({
      phase,
      status,
      pending: engine.pending,
      lastSyncedAt: engine.lastSyncedAt,
      syncNow,
      chooseUpload,
      chooseFresh,
      retryLoad: firstLoad,
      signOut,
      forgetDevice,
    }),
    // engine fields change in place; rerender() bumps this provider when they do
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [phase, status, engine.pending, engine.lastSyncedAt, syncNow, chooseUpload, chooseFresh, firstLoad, signOut, forgetDevice],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useSync() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useSync must be used inside <SyncProvider>')
  return ctx
}
