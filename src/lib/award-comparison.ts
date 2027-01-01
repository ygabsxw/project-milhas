import { onRoute } from '../domain/engine'
import { isoDay, passengers, type Offer, type Search, type Wallet } from '../domain/model'
import type { FlightOption } from './flights'

export function matchesAwardQuote(offer: Offer, search: Search) {
  return Boolean(
    search.destinations.length &&
    Number.isSafeInteger(offer.points) &&
    offer.points! > 0 &&
    offer.program &&
    offer.complete &&
    offer.unit === 'total' &&
    offer.freshness !== 'stale' &&
    offer.freshness !== 'announced' &&
    offer.cabin === search.cabin &&
    offer.adults === search.adults &&
    offer.children === search.children &&
    offer.infants === search.infants &&
    (offer.seats ?? 0) >= passengers(search) &&
    onRoute(offer, { ...search, flex: 0 }),
  )
}

export function matchesAwardAnnouncement(offer: Offer, search: Search, now = Date.now()) {
  const observed = Date.parse(offer.observedAt)
  return (
    offer.kind === 'editorial' &&
    offer.category === 'redemption' &&
    offer.freshness === 'announced' &&
    Number.isSafeInteger(offer.points) &&
    (offer.points ?? 0) > 0 &&
    search.origins.includes(offer.origin ?? '') &&
    search.destinations.includes(offer.destination ?? '') &&
    (!offer.depart || offer.depart === search.depart) &&
    (!offer.back || offer.back === search.back) &&
    (!offer.expiresAt || Date.parse(offer.expiresAt) > now) &&
    (!offer.startsAt || Date.parse(offer.startsAt) <= now) &&
    observed <= now &&
    observed > now - 7 * 86_400_000
  )
}

export function lowestObservedCash(flights: FlightOption[], search: Search) {
  return flights
    .filter(
      (flight) =>
        flight.complete &&
        flight.unit === 'total' &&
        flight.currency === 'BRL' &&
        Number.isSafeInteger(flight.price) &&
        flight.price! > 0 &&
        flight.cabin === search.cabin &&
        flight.adults === search.adults &&
        flight.children === search.children &&
        flight.infants === search.infants &&
        flight.depart === search.depart &&
        flight.back === search.back,
    )
    .sort((a, b) => a.price! - b.price!)[0]
}

export function awardThresholds(wallets: Wallet[], cash: number, taxes: number, today = isoDay()) {
  const valuations = new Map<string, { program: string; valuation: number; points: number }>()
  for (const { program, valuation, expires } of wallets) {
    if (!valuation || !Number.isSafeInteger(valuation) || valuation < 0 || (expires && expires < today))
      continue
    const points = Math.floor(((cash - taxes) * 1000) / valuation)
    if (!Number.isSafeInteger(points) || points <= 0) continue
    valuations.set(`${program.toLowerCase()}:${valuation}`, { program, valuation, points })
  }
  return [...valuations.values()]
}
