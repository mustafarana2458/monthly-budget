/** Placeholder shown while a screen's code loads (first visit only; it is cached after that). */
export function ScreenSkeleton() {
  const block = 'rounded-3xl bg-slate-200/70 dark:bg-slate-800/70'
  return (
    <div className="animate-pulse space-y-4" aria-busy="true" aria-label="Loading">
      <div className="h-8 w-48 rounded-xl bg-slate-200/70 dark:bg-slate-800/70" />
      <div className={`h-44 ${block}`} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={`h-24 ${block}`} />
        ))}
      </div>
      <div className={`h-64 ${block}`} />
    </div>
  )
}
