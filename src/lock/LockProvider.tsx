// App lock state. Lock settings live under their own key (not in AppData), so they are never in
// backups: a fingerprint/Face ID credential only works on the device that created it anyway.
// Note: this is a privacy lock for the app's screens. Data in browser storage is not encrypted.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { loadJSON, removeKey, saveJSON } from '../lib/storage'
import { hashPin, verifyPin, type PinRecord } from './crypto'
import { verifyBiometric, type BiometricRecord } from './webauthn'

export const AUTO_LOCK_OPTIONS = [1, 5, 15] as const
export type AutoLockMinutes = (typeof AUTO_LOCK_OPTIONS)[number]

export interface LockConfig {
  v: 1
  pin: PinRecord
  biometric: BiometricRecord | null
  autoLockMin: AutoLockMinutes
  failCount: number
  /** Epoch ms until which PIN entry is blocked (after 5 wrong tries). */
  blockedUntil: number
}

const LOCK_KEY = 'paisa:lock'
export const MAX_TRIES = 5
export const BLOCK_MS = 30_000

type PinResult = 'ok' | 'wrong' | 'blocked'

interface LockCtx {
  config: LockConfig | null
  enabled: boolean
  locked: boolean
  lock: () => void
  tryPin: (pin: string) => Promise<PinResult>
  tryBiometric: () => Promise<boolean>
  enable: (pin: string, autoLockMin: AutoLockMinutes) => Promise<void>
  setBiometric: (rec: BiometricRecord | null) => void
  setAutoLock: (min: AutoLockMinutes) => void
  changePin: (current: string, next: string) => Promise<boolean>
  disable: (current: string) => Promise<boolean>
  /** Remove the lock without a PIN: only used by "Forgot PIN", together with resetting all data. */
  forget: () => void
}

const Ctx = createContext<LockCtx | null>(null)

const load = () => {
  const c = loadJSON<LockConfig>(LOCK_KEY)
  return c && c.v === 1 && c.pin?.hash ? c : null
}

export function LockProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<LockConfig | null>(load)
  const [locked, setLocked] = useState(() => !!load()) // locked on every app open
  const lastActive = useRef(Date.now())

  const save = useCallback((next: LockConfig | null) => {
    if (next) saveJSON(LOCK_KEY, next)
    else removeKey(LOCK_KEY)
    setConfig(next)
  }, [])

  const lock = useCallback(() => {
    if (load()) setLocked(true)
  }, [])

  // Background: blur at once (so the app-switcher snapshot shows nothing) and lock.
  useEffect(() => {
    if (!config) return
    const root = document.documentElement
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        root.classList.add('privacy')
        setLocked(true)
      } else {
        root.classList.remove('privacy')
      }
    }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('pagehide', onVis)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('pagehide', onVis)
      root.classList.remove('privacy')
    }
  }, [config])

  // Inactivity timer.
  useEffect(() => {
    if (!config || locked) return
    lastActive.current = Date.now()
    const bump = () => (lastActive.current = Date.now())
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'] as const
    events.forEach((e) => window.addEventListener(e, bump, { passive: true, capture: true }))
    const id = window.setInterval(() => {
      if (Date.now() - lastActive.current >= config.autoLockMin * 60_000) setLocked(true)
    }, 5_000)
    return () => {
      events.forEach((e) => window.removeEventListener(e, bump, { capture: true }))
      window.clearInterval(id)
    }
  }, [config, locked])

  const tryPin = useCallback(
    async (pin: string): Promise<PinResult> => {
      const c = load()
      if (!c) return 'ok'
      if (Date.now() < c.blockedUntil) return 'blocked'
      if (await verifyPin(pin, c.pin)) {
        save({ ...c, failCount: 0, blockedUntil: 0 })
        setLocked(false)
        return 'ok'
      }
      const failCount = c.failCount + 1
      const blocked = failCount >= MAX_TRIES
      save({ ...c, failCount: blocked ? 0 : failCount, blockedUntil: blocked ? Date.now() + BLOCK_MS : 0 })
      return blocked ? 'blocked' : 'wrong'
    },
    [save],
  )

  const tryBiometric = useCallback(async () => {
    const c = load()
    if (!c?.biometric) return false
    try {
      if (await verifyBiometric(c.biometric)) {
        save({ ...c, failCount: 0, blockedUntil: 0 })
        setLocked(false)
        return true
      }
    } catch (err) {
      console.warn('[lock] biometric unlock failed', err)
    }
    return false
  }, [save])

  const enable = useCallback(
    async (pin: string, autoLockMin: AutoLockMinutes) => {
      save({ v: 1, pin: await hashPin(pin), biometric: null, autoLockMin, failCount: 0, blockedUntil: 0 })
      setLocked(false)
    },
    [save],
  )

  const setBiometric = useCallback((rec: BiometricRecord | null) => {
    const c = load()
    if (c) save({ ...c, biometric: rec })
  }, [save])

  const setAutoLock = useCallback((min: AutoLockMinutes) => {
    const c = load()
    if (c) save({ ...c, autoLockMin: min })
  }, [save])

  const changePin = useCallback(
    async (current: string, next: string) => {
      const c = load()
      if (!c || !(await verifyPin(current, c.pin))) return false
      save({ ...c, pin: await hashPin(next), failCount: 0, blockedUntil: 0 })
      return true
    },
    [save],
  )

  const disable = useCallback(
    async (current: string) => {
      const c = load()
      if (!c || !(await verifyPin(current, c.pin))) return false
      save(null)
      setLocked(false)
      return true
    },
    [save],
  )

  const forget = useCallback(() => {
    save(null)
    setLocked(false)
  }, [save])

  const value = useMemo<LockCtx>(
    () => ({ config, enabled: !!config, locked: !!config && locked, lock, tryPin, tryBiometric, enable, setBiometric, setAutoLock, changePin, disable, forget }),
    [config, locked, lock, tryPin, tryBiometric, enable, setBiometric, setAutoLock, changePin, disable, forget],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useLock(): LockCtx {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useLock must be used inside <LockProvider>')
  return ctx
}
