import type { AlertRule, Offer, Search } from './model.ts'

export type AlertMatchContext = {
  trip?: {
    status: string; origin?: string; destination?: string; from?: string; to?: string
    passengers?: number; cabin?: Search['cabin']; bags?: number
  }
  profile?: { clubs?: string[]; levels?: string[]; banks?: string[] }
  registered?: boolean
  usedBonus?: number
  now?: Date
}

function normalized(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase()
}

function agrees(filter?: string, actual?: string): boolean {
  return !filter || (!!actual && normalized(actual) === normalized(filter))
}

function contains(values: string[] | undefined, value: string): boolean {
  return Array.isArray(values) && values.some((item) => typeof item === 'string' && agrees(value, item))
}

function active(offer: Offer, time: number): boolean {
  const starts = offer.startsAt == null ? -Infinity : Date.parse(offer.startsAt)
  const expires = offer.expiresAt == null ? NaN : Date.parse(offer.expiresAt)
  return !offer.review && offer.freshness !== 'stale' && starts <= time && expires > time
}

function totalBrl(offer: Offer): number | undefined {
  const price = offer.price
  if (!Number.isSafeInteger(price) || price! < 0 || offer.currency !== 'BRL' || offer.unit !== 'total') return
  if (offer.feesIncluded === undefined) return
  const fees = offer.feesIncluded === true ? 0 : offer.fees
  const extras = offer.extras
  if (!Number.isSafeInteger(fees) || fees! < 0 || !Number.isSafeInteger(extras) || extras! < 0) return
  const total = price! + fees! + extras!
  if (Number.isSafeInteger(total)) return total
}

export function knownBonusBps(offer: Offer, profile: AlertMatchContext['profile']): number | undefined {
  if (Array.isArray(offer.excluded) && offer.excluded.length && (
    !offer.partner || offer.excluded.some((item) => agrees(item, offer.partner))
  )) return
  if (Array.isArray(offer.tiers) && offer.tiers.length) {
    const eligible = offer.tiers.filter((tier) => tier && (
      (!tier.club || contains(profile?.clubs, tier.club)) &&
      (!tier.level || contains(profile?.levels, tier.level)) &&
      (!tier.bank || contains(profile?.banks, tier.bank))
    ))
    const bonuses = eligible.map((tier) => tier.bonusBps).filter((value) => Number.isSafeInteger(value) && value >= 0)
    if (bonuses.length) return Math.max(...bonuses)
  }
  if (Number.isSafeInteger(offer.bonusBps) && offer.bonusBps! >= 0) return offer.bonusBps
}

function applicableBonus(offer: Offer, context: AlertMatchContext): number | undefined {
  if (offer.requiresRegistration !== false && !context.registered) return
  return knownBonusBps(offer, context.profile)
}

function effectivePurchasePoints(offer: Offer, context: AlertMatchContext): bigint | undefined {
  const { points, min, multiple, cap } = offer
  const bps = applicableBonus(offer, context)
  if (bps === undefined || !Number.isSafeInteger(points) || points! <= 0 ||
      (min !== undefined && points! < min) || (multiple !== undefined && (!multiple || points! % multiple))) return
  const base = BigInt(points!)
  const bonus = (base * BigInt(bps)) / 10_000n
  if (cap === undefined) return base + bonus
  if (!Number.isSafeInteger(cap) || cap < 0) return
  const used = context.usedBonus ?? offer.usedBonus
  if (used == null) return
  if (!Number.isSafeInteger(used) || used < 0) return
  const remaining = BigInt(Math.max(0, cap - used))
  return base + (bonus > remaining ? remaining : bonus)
}

export function matchesAlert(rule: AlertRule, offer: Offer, context: AlertMatchContext = {}): boolean {
  if (!['immediate', 'digest'].includes(rule.mode) || !active(offer, (context.now ?? new Date()).getTime())) return false
  if (
    !agrees(rule.category, offer.category) || !agrees(rule.origin, offer.origin) ||
    !agrees(rule.destination, offer.destination) || !agrees(rule.region, offer.region) ||
    !agrees(rule.program, offer.program) || !agrees(rule.partner, offer.partner)
  ) return false
  const trip = context.trip
  if (rule.tripId && (!trip || trip.status !== 'planned')) return false
  if (trip && (
    !agrees(trip.origin, offer.origin) || !agrees(trip.destination, offer.destination) ||
    !agrees(trip.cabin, offer.cabin) ||
    (trip.bags !== undefined && !(offer.bags !== undefined && offer.bags >= trip.bags))
  )) return false
  const starts = [rule.from, trip?.from].filter(Boolean) as string[]
  const ends = [rule.to, trip?.to].filter(Boolean) as string[]
  if (starts.some((start) => !offer.depart || offer.depart < start)) return false
  if (ends.some((end) => !offer.depart || (offer.back ?? offer.depart) > end)) return false

  const minSeats = Math.max(rule.minSeats ?? 0, trip?.passengers ?? 0)
  if (minSeats > 0 && (
    offer.kind !== 'quote' || !offer.complete || !Number.isSafeInteger(offer.seats) || offer.seats! < minSeats
  )) return false
  if (minSeats > 0 && (rule.maxPrice !== undefined || rule.maxPoints !== undefined)) {
    const { adults, children, infants } = offer
    const counts = [adults, children, infants]
    if (counts.some((value) => !Number.isSafeInteger(value) || value! < 0) || adults! < 1) return false
    const pricedPassengers = adults! + children! + infants!
    if (trip?.passengers !== undefined ? pricedPassengers !== trip.passengers : pricedPassengers < minSeats) return false
  }
  if (rule.maxPrice !== undefined && !((totalBrl(offer) ?? Infinity) <= rule.maxPrice)) return false
  if (rule.maxPoints !== undefined && (
    !rule.program || offer.unit !== 'total' || !Number.isSafeInteger(offer.points) ||
    offer.points! < 0 || offer.points! > rule.maxPoints
  )) return false
  if (rule.minBonusBps != null) {
    const rate = applicableBonus(offer, context)
    if (rate == null || !Number.isSafeInteger(rule.minBonusBps) || rate < rule.minBonusBps) return false
    if (offer.cap != null) {
      const consumed = context.usedBonus ?? offer.usedBonus
      if (consumed == null || !Number.isSafeInteger(consumed) || consumed < 0) return false
      const input = offer.points ?? offer.min
      if (!input || !Number.isSafeInteger(input) || !Number.isSafeInteger(offer.cap)) return false
      if (input < (offer.min ?? 1) || input % (offer.multiple ?? 1) !== 0) return false
      let base = BigInt(input)
      if (offer.category === 'transfer') {
        const { ratioIn, ratioOut } = offer
        if (!ratioIn || !ratioOut || ![ratioIn, ratioOut].every(Number.isSafeInteger)) return false
        base = base * BigInt(ratioOut) / BigInt(ratioIn)
      }
      const remaining = BigInt(Math.max(0, offer.cap - consumed))
      const earned = base * BigInt(rate) / 10_000n
      const bonus = earned > remaining ? remaining : earned
      if (base <= 0n || bonus * 10_000n < base * BigInt(rule.minBonusBps)) return false
    }
  }
  if (rule.maxPerThousand !== undefined) {
    const total = totalBrl(offer)
    const points = offer.category === 'purchase' ? effectivePurchasePoints(offer, context) : undefined
    if (total === undefined || points === undefined || !Number.isSafeInteger(rule.maxPerThousand) ||
        rule.maxPerThousand < 0 || (BigInt(total) * 1000n + points / 2n) / points > BigInt(rule.maxPerThousand)) return false
  }
  return true
}

export function telegramDeliveryAt(rule: AlertRule, timezone: string | undefined, now = new Date()): string {
  let formatter: Intl.DateTimeFormat
  const format = (timeZone: string) => new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' })
  try { formatter = format(timezone || 'America/Sao_Paulo') } catch { formatter = format('America/Sao_Paulo') }

  const quietFrom = rule.quietFrom
  const quietTo = rule.quietTo
  const isQuiet = (hour: number) => {
    if (typeof quietFrom !== 'number' || typeof quietTo !== 'number' || quietFrom === quietTo) return false
    return quietFrom < quietTo ? hour >= quietFrom && hour < quietTo : hour >= quietFrom || hour < quietTo
  }
  if (rule.mode !== 'digest' && !isQuiet(Number(formatter.format(now)))) return now.toISOString()

  // Scan UTC minutes so zones with non-hour offsets and DST changes follow local time.
  const firstMinute = Math.floor(now.getTime() / 60_000) * 60_000 + 60_000
  let digestReady = rule.mode !== 'digest'
  let lastHour = Number(formatter.format(now))
  for (let minute = 0; minute < 60 * 50; minute++) {
    const candidate = new Date(firstMinute + minute * 60_000)
    const hour = Number(formatter.format(candidate))
    if (hour === 9 && lastHour !== 9) digestReady = true
    if (digestReady && !isQuiet(hour)) return candidate.toISOString()
    lastHour = hour
  }
  return new Date(now.getTime() + 24 * 3_600_000).toISOString()
}
