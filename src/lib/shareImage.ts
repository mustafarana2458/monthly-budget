// Draws the month-end summary as a 1080×1350 PNG (a portrait social-post size) on a canvas,
// then shares it with the system share sheet or downloads it.

import { formatMoney } from './currency'
import { monthLabel } from './dates'
import type { MonthEndStats } from './monthEnd'

const W = 1080
const H = 1350
const FONT = '"Inter Variable", Inter, "Segoe UI", system-ui, sans-serif'

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

const pct = (n: number) => `${Math.round(n * 100)}%`

export async function renderMonthEndImage(stats: MonthEndStats, currency: string, showAmounts: boolean): Promise<Blob> {
  // Make sure the app font is ready so the image doesn't fall back mid-draw.
  try {
    await Promise.all([document.fonts.load(`800 120px ${FONT}`), document.fonts.load(`600 40px ${FONT}`)])
  } catch {
    /* system font is fine */
  }

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas is not available')
  const money = (n: number) => formatMoney(Math.round(n), currency, { maxDecimals: 0 })

  // Background
  const bg = ctx.createLinearGradient(0, 0, W, H)
  bg.addColorStop(0, '#059669')
  bg.addColorStop(1, '#064e3b')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = 'rgba(255,255,255,0.06)'
  ctx.beginPath()
  ctx.arc(W - 80, 140, 320, 0, Math.PI * 2)
  ctx.fill()

  // Brand
  ctx.fillStyle = '#ffffff'
  roundRect(ctx, 80, 80, 72, 72, 18)
  ctx.fill()
  ctx.fillStyle = '#059669'
  ctx.font = `800 46px ${FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('P', 116, 118)
  ctx.textAlign = 'left'
  ctx.fillStyle = '#ffffff'
  ctx.font = `700 40px ${FONT}`
  ctx.fillText('Paisa', 172, 118)
  ctx.fillStyle = 'rgba(255,255,255,0.75)'
  ctx.font = `500 34px ${FONT}`
  ctx.textAlign = 'right'
  ctx.fillText(monthLabel(stats.month), W - 80, 118)
  ctx.textAlign = 'left'

  // Headline
  const name = monthLabel(stats.month).split(' ')[0]
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = 'rgba(255,255,255,0.85)'
  ctx.font = `600 52px ${FONT}`
  ctx.fillText(`${name}: I saved`, 80, 330)
  ctx.fillStyle = '#ffffff'
  ctx.font = `800 220px ${FONT}`
  ctx.fillText(stats.savedPct === null ? '—' : pct(stats.savedPct), 72, 540)
  ctx.fillStyle = 'rgba(255,255,255,0.85)'
  ctx.font = `600 52px ${FONT}`
  ctx.fillText('of my income', 80, 620)

  // Budget badge
  const badge = stats.budget > 0 ? (stats.underBudget ? (showAmounts ? `Under budget by ${money(stats.under)}` : 'Finished under budget') : showAmounts ? `Over budget by ${money(-stats.under)}` : 'Went a little over budget') : 'Tracked every rupee'
  ctx.font = `700 38px ${FONT}`
  const bw = ctx.measureText(badge).width + 120
  ctx.fillStyle = stats.underBudget ? '#fcd34d' : 'rgba(255,255,255,0.18)'
  roundRect(ctx, 80, 680, bw, 84, 42)
  ctx.fill()
  ctx.fillStyle = stats.underBudget ? '#78350f' : '#ffffff'
  ctx.textBaseline = 'middle'
  ctx.fillText(`${stats.underBudget ? '🎉' : '📊'}  ${badge}`, 112, 724)

  // Stats panel
  const rows: [string, string][] = []
  if (showAmounts) rows.push(['Income', money(stats.income)])
  if (stats.budget > 0) rows.push(['Budget used', showAmounts ? `${money(stats.spent)} · ${pct(stats.spent / stats.budget)}` : pct(stats.spent / stats.budget)])
  else if (showAmounts) rows.push(['Spent', money(stats.spent)])
  rows.push(['Saved + invested', showAmounts ? money(stats.put) : stats.savedPct === null ? '—' : `${pct(stats.savedPct)} of income`])
  if (stats.topCategory) {
    const share = stats.spent > 0 ? stats.topCategory.spent / stats.spent : 0
    rows.push(['Biggest spend', `${stats.topCategory.category.emoji} ${stats.topCategory.category.name} · ${showAmounts ? money(stats.topCategory.spent) : pct(share)}`])
  }

  const panelY = 820
  const rowH = 96
  ctx.fillStyle = 'rgba(255,255,255,0.12)'
  roundRect(ctx, 80, panelY, W - 160, rows.length * rowH + 40, 36)
  ctx.fill()
  rows.forEach(([label, value], i) => {
    const y = panelY + 20 + i * rowH + rowH / 2
    ctx.fillStyle = 'rgba(255,255,255,0.75)'
    ctx.font = `500 34px ${FONT}`
    ctx.textAlign = 'left'
    ctx.fillText(label, 124, y)
    ctx.fillStyle = '#ffffff'
    ctx.font = `700 36px ${FONT}`
    ctx.textAlign = 'right'
    ctx.fillText(value, W - 124, y)
    if (i < rows.length - 1) {
      ctx.fillStyle = 'rgba(255,255,255,0.12)'
      ctx.fillRect(124, y + rowH / 2, W - 248, 2)
    }
  })

  // Footer
  ctx.textAlign = 'center'
  ctx.fillStyle = 'rgba(255,255,255,0.6)'
  ctx.font = `500 30px ${FONT}`
  ctx.fillText('Plan → Track → Compare · tracked with Paisa', W / 2, H - 70)

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not create the image'))), 'image/png'))
}

/** Share via the system share sheet where files can be shared (phones), otherwise download. */
export async function shareOrDownload(blob: Blob, fileName: string, text: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([blob], fileName, { type: 'image/png' })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text })
      return 'shared'
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled'
      // fall through to download
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return 'downloaded'
}
