import { expect, it } from 'vitest'
import type { Offer, Search } from '../src/domain/model'
import {
  awardThresholds,
  lowestObservedCash,
  matchesAwardAnnouncement,
  matchesAwardQuote,
} from '../src/lib/award-comparison'
import type { FlightOption } from '../src/lib/flights'

const search: Search = {
  origins: ['VCP'],
  destinations: ['MIA', 'FLL'],
  depart: '2030-01-02',
  back: '2030-01-09',
  adults: 1,
  children: 0,
  infants: 0,
  flex: 3,
  cabin: 'economy',
}
const quote: Offer = {
  origin: 'VCP',
  destination: 'FLL',
  depart: search.depart,
  back: search.back,
  title: 'Férias',
  cabin: 'economy',
  adults: 1,
  children: 0,
  infants: 0,
  seats: 1,
  points: 50000,
  program: 'Azul Fidelidade',
  category: 'flight',
  kind: 'quote',
  source: 'Fonte sintética',
  freshness: 'manual',
  unit: 'total',
  complete: true,
  observedAt: '2027-01-01T13:00:00Z',
}

it('só lista cotações de milhas com as datas, o grupo e a cabine da busca', () => {
  expect(matchesAwardQuote(quote, search)).toBe(true)
  expect(matchesAwardQuote({ ...quote, adults: 2 }, search)).toBe(false)
  expect(matchesAwardQuote({ ...quote, back: '2030-01-10' }, search)).toBe(false)
  expect(matchesAwardQuote({ ...quote, cabin: undefined }, search)).toBe(false)
  expect(matchesAwardQuote({ ...quote, unit: 'from' }, search)).toBe(false)
  expect(matchesAwardQuote({ ...quote, freshness: 'stale' }, search)).toBe(false)
})

it('usa como referência somente uma tarifa em reais com total para o mesmo grupo', () => {
  const flight = { ...quote, points: undefined, price: 200000, currency: 'BRL' } as FlightOption
  expect(
    lowestObservedCash(
      [{ ...flight, price: 99, currency: 'USD' }, { ...flight, price: 999, unit: 'from' }, flight],
      search,
    ),
  ).toBe(flight)
  expect(lowestObservedCash([{ ...flight, adults: 2 }], search)).toBeUndefined()
})

it('mostra anúncios recentes para aeroportos da região sem associá-los a datas desconhecidas', () => {
  const announcement: Offer = {
    ...quote,
    kind: 'editorial',
    category: 'redemption',
    freshness: 'announced',
    review: true,
    depart: undefined,
    back: undefined,
    unit: 'from',
  }
  const now = Date.parse('2027-01-02T13:00:00Z')
  expect(matchesAwardAnnouncement(announcement, search, now)).toBe(true)
  expect(matchesAwardAnnouncement({ ...announcement, destination: 'MCO' }, search, now)).toBe(false)
  expect(matchesAwardAnnouncement({ ...announcement, destination: undefined }, search, now)).toBe(false)
  expect(matchesAwardAnnouncement({ ...announcement, points: undefined }, search, now)).toBe(false)
  expect(matchesAwardAnnouncement({ ...announcement, depart: '2030-01-03' }, search, now)).toBe(false)
  expect(
    matchesAwardAnnouncement({ ...announcement, observedAt: '2026-12-26T13:00:00Z' }, search, now),
  ).toBe(false)
  expect(
    matchesAwardAnnouncement({ ...announcement, expiresAt: '2027-01-01T13:00:00Z' }, search, now),
  ).toBe(false)
})

it('desconta taxas antes de calcular o limite de milhas e usa apenas avaliações válidas', () => {
  const wallets = [
    { program: 'Smiles', points: 20000, valuation: 2000 },
    { program: 'Smiles', points: 30000, valuation: 2000 },
    { program: 'Esfera', points: 10000, valuation: 1000, expires: '2026-12-31' },
  ]
  expect(awardThresholds(wallets, 200000, 40000, '2027-01-01')).toEqual([
    { program: 'Smiles', valuation: 2000, points: 80000 },
  ])
  expect(awardThresholds(wallets, 200000, 200000)).toEqual([])
})
