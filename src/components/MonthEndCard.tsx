import { Share2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { formatMoney } from '../lib/currency'
import { monthLabel } from '../lib/dates'
import { monthEndStats } from '../lib/monthEnd'
import { renderMonthEndImage, shareOrDownload } from '../lib/shareImage'
import { useApp } from '../store/AppStore'
import { useToast } from './Toast'
import { Button, Card, Sheet, cx } from './ui'
import { CheckRow } from './wealthUi'

/** "November: you saved 18% of your income", with a share-as-image button. */
export function MonthEndCard({ month }: { month: string }) {
  const { data } = useApp()
  const currency = data.settings.currency
  const st = monthEndStats(data, month)
  const [sharing, setSharing] = useState(false)
  const name = monthLabel(month).split(' ')[0]
  const m = (n: number) => formatMoney(Math.round(n), currency, { maxDecimals: 0 })

  return (
    <Card className="relative overflow-hidden bg-gradient-to-br from-emerald-600 to-emerald-800 text-white ring-0 dark:from-emerald-700 dark:to-emerald-950">
      <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-white/10" />
      <div className="relative flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-medium text-emerald-100">{monthLabel(month)} wrap-up</p>
          <p className="mt-1 text-2xl font-extrabold leading-tight sm:text-3xl">
            {name}: you saved {st.savedPct === null ? '—' : `${Math.round(st.savedPct * 100)}%`} of your income
          </p>
          <p className="mt-2 text-sm text-emerald-50/90">
            {st.budget > 0
              ? st.underBudget
                ? `🎉 Finished ${m(st.under)} under budget.`
                : `Went ${m(-st.under)} over budget.`
              : `${st.transactions} transactions tracked.`}
            {st.topCategory && ` Biggest spend: ${st.topCategory.category.emoji} ${st.topCategory.category.name} (${m(st.topCategory.spent)}).`}
          </p>
        </div>
        <Button variant="secondary" className="shrink-0 !bg-white !text-emerald-800 hover:!bg-emerald-50" onClick={() => setSharing(true)}>
          <Share2 size={16} /> Share
        </Button>
      </div>
      <ShareSheet open={sharing} onClose={() => setSharing(false)} month={month} />
    </Card>
  )
}

function ShareSheet({ open, onClose, month }: { open: boolean; onClose: () => void; month: string }) {
  const { data } = useApp()
  const toast = useToast()
  const currency = data.settings.currency
  const [showAmounts, setShowAmounts] = useState(false)
  const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    let url: string | null = null
    renderMonthEndImage(monthEndStats(data, month), currency, showAmounts)
      .then((blob) => {
        if (cancelled) return
        url = URL.createObjectURL(blob)
        setImage({ blob, url })
      })
      .catch(() => !cancelled && setImage(null))
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [open, data, month, currency, showAmounts])

  const share = async () => {
    if (!image) return
    setBusy(true)
    try {
      const fileName = `paisa-${month}.png`
      const res = await shareOrDownload(image.blob, fileName, `My ${monthLabel(month)} with Paisa`)
      if (res === 'downloaded') toast({ message: <>Saved <b>{fileName}</b></> })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Share your month">
      <div className="space-y-4">
        <div className={cx('mx-auto aspect-[4/5] w-full max-w-xs overflow-hidden rounded-2xl bg-slate-100 shadow-md dark:bg-slate-800', !image && 'animate-pulse')}>
          {image && <img src={image.url} alt={`${monthLabel(month)} summary image`} className="h-full w-full object-cover" />}
        </div>
        <CheckRow checked={showAmounts} onChange={setShowAmounts} label="Show amounts" hint="Off: the image shows percentages only, so your income stays private." />
        <div className="flex gap-3">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            Close
          </Button>
          <Button className="flex-1" onClick={share} disabled={!image || busy}>
            <Share2 size={16} /> {typeof navigator !== 'undefined' && 'share' in navigator ? 'Share image' : 'Download image'}
          </Button>
        </div>
      </div>
    </Sheet>
  )
}
