export function billingPeriod(anchor: Date, now: Date) {
  function inMonth(offset: number) {
    const billingMonth = new Date(now.getTime())
    billingMonth.setUTCDate(1)
    billingMonth.setUTCMonth(now.getUTCMonth() + offset)
    const lastDay = new Date(
      Date.UTC(billingMonth.getUTCFullYear(), billingMonth.getUTCMonth() + 1, 0),
    ).getUTCDate()
    billingMonth.setUTCDate(Math.min(anchor.getUTCDate(), lastDay))
    billingMonth.setUTCHours(anchor.getUTCHours(), anchor.getUTCMinutes(), anchor.getUTCSeconds(), 0)
    return billingMonth
  }
  const offset = now < inMonth(0) ? -1 : 0
  return { start: inMonth(offset).toISOString(), end: inMonth(offset + 1).toISOString() }
}

export function flightProviderConfig(getEnv: (name: string) => string | undefined, now = new Date()) {
  const apiKey = getEnv('SERPAPI_KEY')?.trim()
  const cursorSecret = getEnv('SERPAPI_CURSOR_SECRET')
  const anchorRaw = getEnv('SERPAPI_BILLING_ANCHOR')
  const monthlyCap = Number(getEnv('SERPAPI_MONTHLY_CAP') ?? 0)
  const cache = Number(getEnv('SERPAPI_CACHE_SECONDS') ?? 0)
  if (
    !apiKey ||
    !cursorSecret ||
    cursorSecret.length < 32 ||
    !anchorRaw ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(anchorRaw) ||
    !Number.isInteger(monthlyCap) ||
    monthlyCap < 1 ||
    monthlyCap > 250
  )
    return null
  const anchor = new Date(anchorRaw)
  if (!Number.isFinite(anchor.getTime()) || anchor.toISOString().replace('.000Z', 'Z') !== anchorRaw)
    return null
  return {
    apiKey,
    cursorSecret,
    monthlyCap,
    period: billingPeriod(anchor, now),
    cacheSeconds: Number.isInteger(cache) && cache >= 0 && cache <= 900 ? cache : 0,
  }
}
