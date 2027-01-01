import type { Category, Offer } from './model.ts'

export type SourcePolicy = {
  name: string
  kind: 'announcement' | 'editorial' | 'alert'
  program?: string
  category?: Category
  hosts: string[]
  officialUrl?: string
  timezone?: string
}

export type ImportCandidate = {
  externalId: string
  title: string
  evidence?: string
  url?: string
  receivedAt: string
}

const tags: [Category, RegExp][] = [
  ['transfer', /\b(?:transferencia|transfira|transferir)\b.*\b(?:pontos|milhas|bonus)\b/],
  ['balance', /\b(?:reativacao|reative|renovacao|renove|vencimento)\b.*\b(?:pontos|milhas|saldo)\b/],
  ['club', /\b(?:assine|clube|upgrade|adesao)\b/],
  ['shopping', /\b(?:pontos por real|milhas por real|pontos por dolar|acumule|acumulo)\b/],
  ['purchase', /\b(?:compre|compra de)\b.*\b(?:pontos|milhas)\b/],
  ['redemption', /\b(?:resgate|emissao|emita|pontos mais dinheiro|milhas mais dinheiro)\b/],
  ['flight', /\b(?:voos?|passagens?|tarifas?|aereo|queda de preco)\b/],
  ['partner', /\b(?:hotel|locadora|locacao|cashback|parceiro)\b/],
]

const programs = ['LATAM Pass', 'Azul Fidelidade', 'Smiles', 'Livelo', 'Esfera', 'AAdvantage', 'TAP Miles&Go', 'Iberia Plus']

export function safeText(value: string, max: number): string {
  return value
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/https?:\/\/[^\s<>"']+/gi, '')
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, '')
    .replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, '')
    .replace(/\b(?:\d[ -]?){10,}\b/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
}

export function canonicalUrl(input: unknown, hosts: string[], publicArticle = false): string | undefined {
  if (typeof input !== 'string' || input.length > 600) return
  try {
    const url = new URL(input)
    if (url.protocol !== 'https:' || url.username || url.password || url.port || !hosts.includes(url.hostname)) return
    if (/%2f|%5c|%00/i.test(url.pathname)) return
    for (const part of url.pathname.split('/')) {
      if (!/^[\w-]{32,}$/.test(part) || !/\d/.test(part)) continue
      // Only a public RSS article may contain a numeric, hyphenated headline.
      const words = part.split('-')
      if (!publicArticle || !words.every(word => /^[a-z0-9]{1,24}$/.test(word)) ||
        words.filter(word => /^[a-z]{3,}$/.test(word)).length < 3) return
    }
    url.search = ''
    url.hash = ''
    return url.href
  } catch { return undefined }
}

function plain(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

function dateAfterDeadline(raw: string, timezone?: string): string | undefined {
  const literal = raw.match(/(?:válid[ao]|validad[e]|termina|expira|encerra|até).{0,20}\b(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2}))/i)
  if (literal && Number.isFinite(Date.parse(literal[1]))) return new Date(literal[1]).toISOString()
  // Only a stated date with a configured source timezone supports conversion.
  const local = raw.match(/(?:v[aá]lid[ao] at[eé]|validad[e]|termina em|expira em|encerra em)\s*:?\s*(?:dia\s+)?(\d{2})\/(\d{2})\/(\d{4})(?:\s+(?:às|as)\s+(\d{2})(?:h(\d{2})?|:(\d{2})))?/i)
  if (!local || !timezone) return
  const [, day, month, year, hour, minutesAfterH, minutesAfterColon] = local
  const minute = minutesAfterH ?? minutesAfterColon ?? '0'
  if (!hour && /^\s+(?:às|as)\b/i.test(raw.slice(local.index! + local[0].length))) return
  const dayStart = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
  if (dayStart.toISOString().slice(0, 10) !== year + '-' + month + '-' + day) return
  if (hour && (Number(hour) > 23 || Number(minute) > 59)) return
  const localMs = dayStart.getTime() + (hour ? (Number(hour) * 60 + Number(minute)) * 60_000 : 86_400_000)
  try {
    const tzDate = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone, timeZoneName: 'longOffset', hour: '2-digit',
    })
    const offset = (ms: number) => {
      const parts = tzDate.formatToParts(new Date(ms))
      const rawOffset = parts.find((part) => part.type === 'timeZoneName')?.value
      const match = rawOffset?.match(/^GMT([+-])(\d\d):(\d\d)$/)
      if (!match) return 0
      return (match[1] === '-' ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3])) * 60_000
    }
    const corrected = localMs - offset(localMs)
    if (offset(corrected) !== offset(localMs)) return
    return new Date(corrected).toISOString()
  } catch { return undefined }
}

function announcedPrice(raw: string): Pick<Offer, 'price' | 'currency' | 'unit'> {
  const matches = [...raw.matchAll(/(?:(a partir de)\s+)?R\$\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d\d))?(?:\s*(por pessoa|total|por trecho))?/gi)]
  const data = new Map<number, Set<NonNullable<Offer['unit']>>>()
  for (const [, from, major, cents, qualifier] of matches) {
    const price = Number(major.replaceAll('.', '')) * 100 + Number(cents ?? '00')
    if (!Number.isSafeInteger(price) || price <= 0) continue
    const units = data.get(price) ?? new Set()
    const unit = from ? 'from' : qualifier?.toLowerCase() === 'por pessoa' ? 'per_person'
      : qualifier?.toLowerCase() === 'total' ? 'total' : 'unknown'
    units.add(unit)
    data.set(price, units)
  }
  if (data.size !== 1) return {}
  const [[price, units]] = data
  if (units.size > 1) units.delete('unknown')
  if (units.size !== 1) return {}
  return { price, currency: 'BRL', unit: [...units][0] }
}

function awardAmount(text: string) {
  const amounts = new Set<number>()
  for (const match of text.matchAll(/(?<![\d.,])([1-9]\d{0,2}(?:\.\d{3})+|[1-9]\d*)(?:,(\d{1,3}))?\s*(mil\s+)?(?:milhas|pontos)\b(?! por (?:real|dolar))/gi)) {
    const [, whole, decimal, thousand] = match
    if (decimal && !thousand) continue
    const value = Number(whole.replaceAll('.', '')) * (thousand ? 1000 : 1) + Number((decimal ?? '').padEnd(3, '0'))
    if (Number.isSafeInteger(value) && value > 0) amounts.add(value)
  }
  return amounts
}

export function parseCandidate(input: ImportCandidate, policy: SourcePolicy, publicFeed = false): Offer {
  const title = safeText(input.title, 160)
  const details = safeText(input.evidence ?? '', 320)
  const combined = [title, details].filter(Boolean).join(' ')
  const normalized = plain(combined)
  const tagged = tags.find(([, pattern]) => pattern.test(normalized))?.[0]
  const precise = awardAmount(plain(details))
  const amounts = precise.size ? precise : awardAmount(plain(title))
  const redemption = amounts.size > 0 && (!tagged || tagged === 'flight' || tagged === 'redemption') &&
    /\b(?:trechos?|passagens?|voos?|voe|viaje|executiva|economica|emita|emissao|resgate|bilhetes?)\b/.test(normalized)
  const category = policy.category ?? (redemption ? 'redemption' : tagged)
  const award = category === 'redemption' && amounts.size === 1 ? {
    points: [...amounts][0],
    unit: /a partir de/i.test(combined) ? 'from' as const : 'unknown' as const,
    feesIncluded: /(?:\+|mais)\s*taxas/i.test(combined) ? false : undefined,
  } : undefined
  const program = policy.program ?? programs.find((name) => normalized.includes(plain(name)))
  const explicitRoute = combined.match(/\b(?:[Rr]ota\s*:?\s*|de\s+)([A-Z]{3})\s*(?:→|–|->|\spara\s|\sa\s)\s*([A-Z]{3})\b/)
  const expiresAt = dateAfterDeadline(combined, policy.timezone)
  const url = canonicalUrl(input.url, policy.hosts, publicFeed && policy.kind === 'editorial') ?? canonicalUrl(policy.officialUrl, policy.hosts)
  return {
    title: title || 'Oportunidade encaminhada para revisão',
    source: policy.name,
    category: category ?? 'partner',
    kind: policy.kind,
    freshness: 'announced',
    observedAt: input.receivedAt,
    details: details || undefined,
    url,
    expiresAt,
    origin: explicitRoute?.[1],
    destination: explicitRoute?.[2],
    program,
    review: !category || !expiresAt || !url || !title,
    ...(award ?? announcedPrice(combined)),
  }
}
