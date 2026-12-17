import confetti from 'canvas-confetti'
import { prefersReducedMotion } from '../appearance/model'

const COLORS = ['#10b981', '#34d399', '#f59e0b', '#3b82f6', '#a855f7']

/** A short celebratory burst. Skipped when the user prefers reduced motion. */
export function celebrate() {
  if (prefersReducedMotion()) return
  confetti({ particleCount: 120, spread: 80, origin: { y: 0.6 }, colors: COLORS })
  setTimeout(() => confetti({ particleCount: 60, angle: 60, spread: 60, origin: { x: 0 }, colors: COLORS }), 250)
  setTimeout(() => confetti({ particleCount: 60, angle: 120, spread: 60, origin: { x: 1 }, colors: COLORS }), 400)
}
