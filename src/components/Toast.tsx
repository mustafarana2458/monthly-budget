import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle2 } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'

interface ToastOptions {
  message: ReactNode
  action?: { label: string; onClick: () => void }
  duration?: number
}

interface ToastItem extends ToastOptions {
  id: number
}

const Ctx = createContext<((t: ToastOptions) => void) | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastItem | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const seq = useRef(0)

  const show = useCallback((t: ToastOptions) => {
    seq.current += 1
    setToast({ ...t, id: seq.current })
  }, [])

  useEffect(() => {
    window.clearTimeout(timer.current)
    if (toast) timer.current = window.setTimeout(() => setToast(null), toast.duration ?? 5000)
    return () => window.clearTimeout(timer.current)
  }, [toast])

  return (
    <Ctx.Provider value={show}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-[60] flex justify-center pl-4 pr-20 md:bottom-8 md:pl-64 md:pr-28">
        <AnimatePresence>
          {toast && (
            <motion.div
              key={toast.id}
              role="status"
              initial={{ y: 24, opacity: 0, scale: 0.95 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 24, opacity: 0, scale: 0.95 }}
              transition={{ type: 'spring', bounce: 0.3, duration: 0.4 }}
              className="pointer-events-auto flex max-w-md items-center gap-3 rounded-2xl bg-slate-900 py-2.5 pl-4 pr-2 text-sm text-white shadow-xl dark:bg-slate-100 dark:text-slate-900"
            >
              <CheckCircle2 size={18} className="shrink-0 text-emerald-400 dark:text-emerald-600" />
              <span className="min-w-0 flex-1">{toast.message}</span>
              {toast.action ? (
                <button
                  onClick={() => {
                    toast.action!.onClick()
                    setToast(null)
                  }}
                  className="rounded-xl px-3 py-1.5 font-bold text-emerald-400 hover:bg-white/10 dark:text-emerald-600 dark:hover:bg-slate-900/10"
                >
                  {toast.action.label}
                </button>
              ) : (
                <span className="w-2" />
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  )
}

export function useToast() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>')
  return ctx
}
