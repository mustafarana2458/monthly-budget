import type { LucideIcon } from 'lucide-react'
import { Card } from './ui'

export function ComingSoon({ title, phase, icon: Icon, description }: { title: string; phase: number; icon: LucideIcon; description: string }) {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{title}</h1>
      <Card className="flex flex-col items-center py-14 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-3xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">
          <Icon size={30} />
        </span>
        <p className="mt-4 font-semibold text-slate-900 dark:text-white">Arrives in Phase {phase}</p>
        <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">{description}</p>
      </Card>
    </div>
  )
}
