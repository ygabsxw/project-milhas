import { describe, expect, it } from 'vitest'
import {
  normalizeFlightNumbers,
  separateBookings,
  validCapacity,
  type CapacityClaim,
} from '../src/features/trip-capacity'

const first: CapacityClaim = {
  id: 'c1',
  owner: 'member1',
  updatedAt: '2027-01-01T13:00:00Z',
  capacity: {
    optionId: 'shared-trip-option',
    flights: 'LA3290, LA3291',
    program: 'LATAM Pass',
    adults: 1,
    children: 1,
    infants: 0,
    cash: 55000,
    points: 40000,
    confirmed: true,
  },
}
const second: CapacityClaim = {
  ...first,
  id: 'c2',
  owner: 'member2',
  capacity: { ...first.capacity, program: 'AAdvantage', cash: 23000, points: 20000, children: 0 },
}
const group = { adults: 2, children: 1, infants: 0 }
const options = new Set([first.capacity.optionId])
const members = new Set([first.owner, second.owner])

describe('Reservas separadas para uma viagem compartilhada', () => {
  it('soma somente dinheiro e conserva os pontos por programa e titular', () => {
    const plans = separateBookings([first, second], options, members, group, true)
    expect(plans).toEqual([{ first, second, cash: 78000 }])
  })

  it('exige aprovação, assentos equivalentes e titulares ativos', () => {
    const plans = (claims: CapacityClaim[], approved = true) =>
      separateBookings(claims, options, members, group, approved)
    expect(plans([first, second], false)).toEqual([])
    expect(plans([first, { ...second, owner: first.owner }])).toEqual([])
    expect(plans([first, { ...second, owner: 'outside' }])).toEqual([])
    expect(plans([first, { ...second, capacity: { ...second.capacity, children: 1 } }])).toEqual([])
    expect(
      plans([first, { ...second, capacity: { ...second.capacity, flights: 'LA3390, LA3391' } }]),
    ).toEqual([])
    expect(separateBookings([first, second], new Set(), members, group, true)).toEqual([])
  })

  it('usa a declaração mais recente e recusa custos inválidos', () => {
    const older = {
      ...first,
      id: 'old',
      updatedAt: '2027-01-01T10:00:00Z',
      capacity: { ...first.capacity, cash: 0 },
    }
    expect(separateBookings([older, first, second], options, members, group, true)).toEqual([
      { first, second, cash: 78000 },
    ])
    expect(validCapacity({ ...first.capacity, cash: -1 })).toBe(false)
    expect(validCapacity({ ...first.capacity, confirmed: false })).toBe(false)
    expect(normalizeFlightNumbers('la 3290, LA 3291')).toBe('LA3290, LA3291')
  })
})
