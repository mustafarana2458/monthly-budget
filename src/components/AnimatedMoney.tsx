import { animate, useReducedMotionConfig } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { formatMoney } from '../lib/currency'
import { useCurrency } from '../store/AppStore'

/** Money value that counts up/down to its new value whenever it changes. */
export function AnimatedMoney({ value, className, signed }: { value: number; className?: string; signed?: boolean }) {
  const currency = useCurrency()
  const reduce = useReducedMotionConfig()
  const [shown, setShown] = useState(value)
  const current = useRef(value)

  useEffect(() => {
    if (reduce) {
      current.current = value
      setShown(value)
      return
    }
    const controls = animate(current.current, value, {
      duration: 0.7,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => {
        current.current = v
        setShown(v)
      },
    })
    return () => controls.stop()
  }, [value, reduce])

  const display = Number.isInteger(value) ? Math.round(shown) : shown
  return <span className={`tabular-nums ${className ?? ''}`}>{formatMoney(display, currency, { signed })}</span>
}
