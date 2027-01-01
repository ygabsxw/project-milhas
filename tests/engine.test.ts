import { describe, expect, it } from 'vitest'
import {
  additional,
  medianDaily,
  perThousand,
  simulate,
  strategies,
  totalBrl,
  onRoute,
} from '../src/domain/engine'
import {
  active,
  cents,
  emptyProfile,
  defaultSearch,
  isoDay,
  safeLink,
  type Offer,
} from '../src/domain/model'
const s = { ...defaultSearch(['CNF']), destinations: ['REC'], adults: 4 }
const quote: Offer = {
  ...s,
  origin: 'CNF',
  destination: 'REC',
  category: 'flight',
  kind: 'quote',
  freshness: 'manual',
  program: 'P',
  source: 'Fixture',
  observedAt: new Date().toISOString(),
  title: 'Exemplo',
  price: 0,
  points: 240000,
  currency: 'BRL',
  fees: 80000,
  extras: 0,
  feesIncluded: false,
  unit: 'total',
  expiresAt: '2099-01-01T00:00:00Z',
  seats: 4,
  complete: true,
  bags: 1,
  stops: 0,
}
const transfer: Offer = {
  title: 'Exemplo histórico',
  source: 'Fixture Smiles',
  program: 'Smiles',
  category: 'transfer',
  kind: 'announcement',
  freshness: 'announced',
  observedAt: '2026-12-29T12:00:00Z',
  startsAt: '2026-12-28T03:00:00Z',
  expiresAt: '2026-12-31T03:00:00Z',
  creditAt: '2027-01-14T23:00:00Z',
  ratioIn: 1,
  ratioOut: 1,
  bonusBps: 4000,
  tiers: [
    { club: 'Smiles', bonusBps: 8000 },
    { level: 'Magno', bonusBps: 8000 },
    { level: 'Diamante', bonusBps: 8000 },
  ],
  excluded: ['Esfera'],
  requiresRegistration: true,
  cap: 300000,
}
describe('cálculos por titular e produto', () => {
  it('mantém centavos e arredonda uma vez', () => {
    expect(cents('12,04')).toBe(1204)
    expect(cents('12.456')).toBeUndefined()
    expect(perThousand(800000 - 80000, 240000)).toBe(3000)
    expect(perThousand(160000, 100000)).toBe(1600)
    expect(additional(900000, 930000, 9000, 74400)).toBe(459)
    expect(additional(100, 200, 10, 10)).toBeUndefined()
  })
  it('compara quatro passageiros e muda a recomendação de acordo com o milheiro', () => {
    for (const [valuation, expected] of [
      [2000, 560000],
      [3200, 848000],
    ]) {
      const [p] = strategies(quote, s, [{ program: 'P', points: 240000, valuation }], [], emptyProfile)
      expect(p.equivalent).toBe(expected)
      expect(p.cash).toBe(80000)
      expect(p.reasons).toEqual([])
    }
  })
  it('não presume taxas, moeda, bagagem, assentos, saldo ou quantidade total', () => {
    for (const patch of [
      { seats: 1 },
      { adults: 1 },
      { fees: undefined },
      { currency: 'USD' },
      { bags: undefined },
      { unit: 'per_person' as const },
      { complete: false },
      { expiresAt: undefined },
    ]) {
      const [p] = strategies(
        { ...quote, ...patch },
        s,
        [{ program: 'P', points: 240000, valuation: 2000 }],
        [],
        emptyProfile,
      )
      expect(p.reasons.length).toBeGreaterThan(0)
    }
    expect(
      totalBrl({
        ...quote,
        price: 10000,
        feesIncluded: true,
        currency: 'USD',
        fx: { rateMicros: 5100000, source: 'Teste', at: quote.observedAt },
      }),
    ).toBe(51000)
    expect(
      strategies(
        quote,
        s,
        [
          { program: 'B', points: 240000 },
          { program: 'P', points: 400000, expires: '2020-01-01' },
        ],
        [],
        emptyProfile,
      )[0].equivalent,
    ).toBeUndefined()
  })
  it('separa crédito futuro e evita contar duas vezes os pontos comprados', () => {
    const buy: Offer = {
      ...quote,
      category: 'purchase',
      points: 25000,
      bonusBps: 0,
      price: 50000,
      feesIncluded: true,
      creditAt: '2099-02-01T00:00:00Z',
    }
    const [, p] = strategies(
      { ...quote, points: 35000, fees: 10000 },
      s,
      [{ program: 'P', points: 10000, valuation: 2000 }],
      [{ offer: buy }],
      emptyProfile,
    )
    expect(p).toMatchObject({ blocked: true, cash: 60000, equivalent: 80000 })
  })
  it('usa somente a origem na transferência e respeita quantidade mínima e teto', () => {
    const c: Offer = {
      ...transfer,
      unit: 'total',
      currency: 'BRL',
      price: 0,
      feesIncluded: true,
      extras: 0,
      program: 'P',
      partner: 'B',
      startsAt: undefined,
      expiresAt: quote.expiresAt,
      bonusBps: 10000,
      min: 10000,
      multiple: 1000,
      cap: 20000,
    }
    const [, p] = strategies(
      { ...quote, points: 70000 },
      s,
      [{ program: 'B', points: 51000, valuation: 3000 }],
      [{ offer: c }],
      emptyProfile,
    )
    expect(p.equivalent).toBe(230000)
    expect(p.reasons.join(' ')).toContain('Cadastro')
    expect(simulate({ ...c, ratioIn: 2 }, emptyProfile, 50000).total).toBe(45000)
    expect(simulate({ ...c, cap: undefined }, emptyProfile, 50000).total).toBe(100000)
  })
  it('aplica o regulamento sintético de dezembro e separa vigência de crédito', () => {
    const when = Date.parse(transfer.observedAt)
    const club = { ...emptyProfile, clubs: ['Smiles'] }
    expect(simulate(transfer, club, 50000, true, 'Livelo', 0, when)).toMatchObject({
      total: 90000,
      reasons: [],
    })
    expect(simulate(transfer, emptyProfile, 50000, true, 'Livelo', 0, when).total).toBe(70000)
    expect(simulate(transfer, club, 50000, true, 'Esfera', 0, when).total).toBeUndefined()
    expect(active(transfer, Date.parse(transfer.expiresAt!))).toBe(false)
  })
  it('filtra datas flexíveis e exige dez dias distintos de preços comparáveis', () => {
    expect(onRoute({ ...quote, depart: isoDay(46) }, s)).toBe(false)
    expect(onRoute({ ...quote, depart: isoDay(46) }, { ...s, flex: 1 })).toBe(true)
    const data = Array.from({ length: 10 }, (_, i) => ({
      ...quote,
      points: undefined,
      price: 10000 + i * 100,
      feesIncluded: true,
      observedAt: isoDay(i) + 'T12:00:00Z',
    }))
    expect(medianDaily([...data.slice(1), data[2]], quote).median).toBeUndefined()
    expect(medianDaily([...data, { ...data[0], price: 800000 }], quote).median).toBe(10450)
  })
  it('não cria links inseguros de conteúdo externo', () => {
    for (const url of [
      'javascript:alert(1)',
      'http://foo.com',
      'https://me:pw@example.com/',
      'data:text/html,foo',
    ])
      expect(safeLink(url)).toBeUndefined()
  })
})

import { separateLegs } from '../src/domain/engine'
it('exige consentimento e não compromete o mesmo saldo em duas reservas', () => {
  const out = { ...quote, back: undefined }
  const back = { ...out, origin: quote.destination, destination: quote.origin, depart: s.back }
  const w = { program: 'P', points: 480000, valuation: 2000 }
  expect(separateLegs(out, back, s, [w], emptyProfile, false)).toBeUndefined()
  expect(separateLegs(out, back, s, [{ ...w, points: 300000 }], emptyProfile, true)).toBeUndefined()
  expect(separateLegs(out, back, s, [w], emptyProfile, true)).toEqual({
    cash: 160000,
    equivalent: 1120000,
  })
})
it('deixa o cálculo em aberto em caso de estouro numérico', () => {
  expect(perThousand(Number.MAX_SAFE_INTEGER, 1)).toBeUndefined()
  expect(
    simulate({ ...transfer, ratioOut: Number.MAX_SAFE_INTEGER }, emptyProfile, 50000).total,
  ).toBeUndefined()
})
