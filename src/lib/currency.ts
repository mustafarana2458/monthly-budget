export interface CurrencyInfo {
  code: string
  name: string
  symbol: string
  locale: string // controls digit grouping, e.g. en-IN gives 1,25,000
  flag: string
}

export const CURRENCIES: CurrencyInfo[] = [
  { code: 'PKR', name: 'Pakistani Rupee', symbol: 'Rs', locale: 'en-IN', flag: '🇵🇰' },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', locale: 'en-IN', flag: '🇮🇳' },
  { code: 'BDT', name: 'Bangladeshi Taka', symbol: '৳', locale: 'en-IN', flag: '🇧🇩' },
  { code: 'USD', name: 'US Dollar', symbol: '$', locale: 'en-US', flag: '🇺🇸' },
  { code: 'EUR', name: 'Euro', symbol: '€', locale: 'en-US', flag: '🇪🇺' },
  { code: 'GBP', name: 'British Pound', symbol: '£', locale: 'en-GB', flag: '🇬🇧' },
  { code: 'AED', name: 'UAE Dirham', symbol: 'AED', locale: 'en-US', flag: '🇦🇪' },
  { code: 'SAR', name: 'Saudi Riyal', symbol: 'SAR', locale: 'en-US', flag: '🇸🇦' },
]

export function getCurrency(code: string): CurrencyInfo {
  return CURRENCIES.find((c) => c.code === code) ?? CURRENCIES[0]
}

export function formatNumber(n: number, code: string, maxDecimals = 2): string {
  // Whole numbers show no decimals; fractional ones always show full cents (1,250.50, not 1,250.5).
  const minDecimals = Number.isInteger(Math.round(n * 10 ** maxDecimals) / 10 ** maxDecimals) ? 0 : maxDecimals
  return new Intl.NumberFormat(getCurrency(code).locale, { minimumFractionDigits: minDecimals, maximumFractionDigits: maxDecimals }).format(n)
}

/** "Rs 1,25,000", "$1,250.50", "−Rs 4,200". Letter symbols get a space, sign symbols do not. */
export function formatMoney(amount: number, code: string, opts: { maxDecimals?: number; signed?: boolean } = {}): string {
  const c = getCurrency(code)
  const safe = Number.isFinite(amount) ? amount : 0
  const body = formatNumber(Math.abs(safe), code, opts.maxDecimals ?? 2)
  const sep = /^[A-Za-z]/.test(c.symbol) ? ' ' : ''
  const sign = safe < 0 ? '−' : opts.signed && safe > 0 ? '+' : ''
  return `${sign}${c.symbol}${sep}${body}`
}
