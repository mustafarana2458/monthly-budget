import { motion, useAnimationControls } from 'framer-motion'
import { AlertTriangle, Delete, Fingerprint, Lock, ScanFace } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { isIOS } from '../pwa/install'
import { useApp } from '../store/AppStore'
import { useLock } from './LockProvider'

/** Full-screen PIN pad. Sits above everything (sheets, toasts) and hides the app behind a blur. */
export function LockScreen() {
  const { config, tryPin, tryBiometric, forget } = useLock()
  const { data, resetAll } = useApp()
  const [pin, setPinState] = useState('')
  const pinRef = useRef('')
  const setPin = useCallback((v: string) => {
    pinRef.current = v
    setPinState(v)
  }, [])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(Date.now())
  const [forgot, setForgot] = useState(false)
  const shake = useAnimationControls()
  const autoTried = useRef(false)
  const length = config?.pin.length ?? 4
  const blockedFor = Math.max(0, Math.ceil(((config?.blockedUntil ?? 0) - now) / 1000))
  const hasBio = !!config?.biometric
  const BioIcon = isIOS() ? ScanFace : Fingerprint
  const bioLabel = isIOS() ? 'Face ID / Touch ID' : 'Fingerprint'

  useEffect(() => {
    if (!blockedFor) return
    const id = window.setInterval(() => setNow(Date.now()), 500)
    return () => window.clearInterval(id)
  }, [blockedFor])

  const bio = useCallback(async () => {
    setError(null)
    const ok = await tryBiometric()
    if (!ok) setError(`${bioLabel} didn't work. Use your PIN.`)
  }, [tryBiometric, bioLabel])

  // Android: offer the fingerprint prompt straight away. iOS needs a tap first.
  useEffect(() => {
    if (hasBio && !autoTried.current && !isIOS()) {
      autoTried.current = true
      tryBiometric().catch(() => {})
    }
  }, [hasBio, tryBiometric])

  const submit = useCallback(
    async (value: string) => {
      setBusy(true)
      const res = await tryPin(value)
      setBusy(false)
      if (res === 'ok') return
      setPin('')
      setNow(Date.now())
      shake.start({ x: [0, -14, 14, -10, 10, -4, 0], transition: { duration: 0.4 } })
      setError(res === 'blocked' ? 'Too many wrong tries.' : 'Wrong PIN. Try again.')
    },
    [tryPin, shake, setPin],
  )

  const press = useCallback(
    (d: string) => {
      if (busy || blockedFor > 0) return
      setError(null)
      const p = pinRef.current
      if (p.length >= length) return
      const next = p + d
      setPin(next)
      if (next.length === length) void submit(next)
    },
    [busy, blockedFor, length, submit, setPin],
  )

  const back = useCallback(() => setPin(pinRef.current.slice(0, -1)), [setPin])

  useEffect(() => {
    if (forgot) return
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key)
      else if (e.key === 'Backspace') back()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [press, back, forgot])

  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-y-auto bg-emerald-950/85 px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] text-white backdrop-blur-2xl"
      role="dialog"
      aria-modal="true"
      aria-label="Paisa is locked"
    >
      {forgot ? (
        <div className="w-full max-w-sm space-y-4 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/20 text-rose-300">
            <AlertTriangle size={28} />
          </span>
          <h1 className="text-2xl font-bold">Forgot your PIN?</h1>
          <p className="text-sm text-emerald-50/90">
            For your privacy the PIN can't be recovered. The only way back in is to <b>delete all data on this device</b> and start again.
          </p>
          <p className="rounded-2xl bg-white/10 p-3 text-sm text-emerald-50/90">
            If you downloaded a backup file earlier, you can restore it afterwards in Settings → Your data → Restore. Without a backup, your transactions, goals and everything else are gone for good.
          </p>
          <button
            onClick={() => {
              resetAll()
              forget()
            }}
            className="w-full rounded-2xl bg-rose-600 py-3 font-semibold hover:bg-rose-500"
          >
            Delete all data and reset
          </button>
          <button onClick={() => setForgot(false)} className="w-full rounded-2xl bg-white/10 py-3 font-semibold hover:bg-white/20">
            Cancel, I'll try my PIN
          </button>
        </div>
      ) : (
        <div className="flex w-full max-w-xs flex-col items-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15">
            <Lock size={26} />
          </span>
          <h1 className="mt-4 text-xl font-bold">{data.settings.name ? `Welcome back, ${data.settings.name}` : 'Paisa is locked'}</h1>
          <p className="mt-1 text-sm text-emerald-100/80">{blockedFor ? `Try again in ${blockedFor}s` : 'Enter your PIN'}</p>

          <motion.div animate={shake} className="my-6 flex gap-3" aria-label={`${pin.length} of ${length} digits entered`}>
            {Array.from({ length }, (_, i) => (
              <span key={i} className={`h-3.5 w-3.5 rounded-full border-2 border-white/80 transition ${i < pin.length ? 'bg-white' : ''}`} />
            ))}
          </motion.div>
          <p className="h-5 text-sm font-medium text-rose-200" role="alert">
            {error}
          </p>

          <div className="mt-4 grid w-full grid-cols-3 gap-3">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
              <Key key={d} onClick={() => press(d)} disabled={busy || blockedFor > 0}>
                {d}
              </Key>
            ))}
            {hasBio ? (
              <Key onClick={bio} label={`Unlock with ${bioLabel}`} disabled={busy}>
                <BioIcon size={26} />
              </Key>
            ) : (
              <span />
            )}
            <Key onClick={() => press('0')} disabled={busy || blockedFor > 0}>
              0
            </Key>
            <Key onClick={back} label="Delete digit" disabled={busy || !pin}>
              <Delete size={24} />
            </Key>
          </div>

          {hasBio && (
            <button onClick={bio} className="mt-5 text-sm font-semibold text-emerald-100 hover:underline">
              Use {bioLabel}
            </button>
          )}
          <button onClick={() => setForgot(true)} className="mt-3 text-sm text-emerald-100/70 hover:underline">
            Forgot PIN?
          </button>
        </div>
      )}
    </div>
  )
}

function Key({ children, onClick, disabled, label }: { children: ReactNode; onClick: () => void; disabled?: boolean; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="flex aspect-square items-center justify-center rounded-full bg-white/10 text-2xl font-semibold transition hover:bg-white/20 active:scale-95 active:bg-white/30 disabled:opacity-40"
    >
      {children}
    </button>
  )
}
