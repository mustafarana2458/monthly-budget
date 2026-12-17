import { AnimatePresence, motion } from 'framer-motion'
import { RefreshCw, X } from 'lucide-react'
import { useRegisterSW } from 'virtual:pwa-register/react'

/** Registers the service worker and offers a reload when a new version has been downloaded. */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      // Look for a new version every hour while the app stays open.
      if (reg) setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000)
    },
  })

  return (
    <AnimatePresence>
      {needRefresh && (
        <motion.div
          initial={{ y: -40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -40, opacity: 0 }}
          role="status"
          className="fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-[70] mx-auto flex w-[min(28rem,calc(100%-2rem))] items-center gap-3 rounded-2xl bg-slate-900 px-4 py-3 text-sm text-white shadow-xl dark:bg-slate-800 dark:ring-1 dark:ring-white/10"
        >
          <span className="flex-1">A new version of Paisa is ready.</span>
          <button onClick={() => updateServiceWorker(true)} className="inline-flex items-center gap-1.5 rounded-full bg-accent-500 px-3 py-1.5 font-semibold text-on-accent hover:bg-accent-400">
            <RefreshCw size={14} /> Reload
          </button>
          <button onClick={() => setNeedRefresh(false)} className="rounded-full p-1 text-slate-400 hover:text-white" aria-label="Later">
            <X size={16} />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
