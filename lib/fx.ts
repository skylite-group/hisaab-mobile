// Shared FX logic — identical to web app
const memCache: Record<string, { rates: Record<string, number>; time: number }> = {}
const CACHE_MS = 30 * 60 * 1000

export async function getRatesForBase(baseCurrency: string): Promise<Record<string, number>> {
  const cached = memCache[baseCurrency]
  if (cached && Date.now() - cached.time < CACHE_MS) return cached.rates

  try {
    const res = await fetch(`https://open.er-api.com/v6/latest/${baseCurrency}`)
    const data = await res.json()
    if (data.result === 'success' && data.rates) {
      memCache[baseCurrency] = { rates: data.rates, time: Date.now() }
      return data.rates
    }
  } catch {}

  // GBP-base fallback
  const fallback: Record<string, number> = {
    GBP: 1, USD: 1.27, EUR: 1.17, AED: 4.67,
    PKR: 376, TRY: 41.2, INR: 106.1, SAR: 4.76,
  }
  if (baseCurrency === 'GBP') return fallback
  const base = fallback[baseCurrency] || 1
  const result: Record<string, number> = {}
  for (const [c, r] of Object.entries(fallback)) result[c] = r / base
  result[baseCurrency] = 1
  return result
}

export function convert(amount: number, from: string, to: string, rates: Record<string, number>): number {
  if (from === to || !amount) return amount
  const rate = rates[from]
  if (!rate) return 0
  return amount / rate
}

export function getCurrencySymbol(currency: string): string {
  const symbols: Record<string, string> = {
    GBP: '£', USD: '$', EUR: '€', AED: 'د.إ',
    PKR: '₨', TRY: '₺', INR: '₹', SAR: '﷼',
  }
  return symbols[currency] || currency + ' '
}
