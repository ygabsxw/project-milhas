export type Travelers = { adults: number; children: number; infants: number }

export type Capacity = Travelers & {
  optionId: string
  flights: string
  program: string
  points: number
  cash: number
  confirmed: true
}

export type CapacityClaim = {
  id: string
  owner: string
  updatedAt: string
  capacity: Capacity
}

export function normalizeFlightNumbers(value: string) {
  const codes = value
    .toUpperCase()
    .split(/[,/;]+/)
    .map((code) => code.replace(/\s/g, ''))
  if (codes.length > 8 || !codes.every((code) => /^[A-Z0-9]{2,3}[0-9]{1,4}[A-Z]?$/.test(code)))
    return undefined
  return codes.join(', ')
}

function nonnegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

export function validCapacity(value: unknown): value is Capacity {
  if (typeof value !== 'object' || value === null) return false
  const claim = value as Partial<Capacity>
  return (
    claim.confirmed === true &&
    typeof claim.optionId === 'string' &&
    claim.optionId.length > 0 &&
    typeof claim.program === 'string' &&
    claim.program.trim().length > 0 &&
    typeof claim.flights === 'string' &&
    claim.flights === normalizeFlightNumbers(claim.flights) &&
    nonnegativeInteger(claim.adults) &&
    claim.adults > 0 &&
    nonnegativeInteger(claim.children) &&
    nonnegativeInteger(claim.infants) &&
    claim.infants <= claim.adults &&
    nonnegativeInteger(claim.points) &&
    claim.points > 0 &&
    nonnegativeInteger(claim.cash)
  )
}

export function combinesExactly(first: Travelers, second: Travelers, group: Travelers) {
  return (
    first.adults + second.adults === group.adults &&
    first.children + second.children === group.children &&
    first.infants + second.infants === group.infants
  )
}

export function separateBookings(
  claims: CapacityClaim[],
  options: Set<string>,
  activeMembers: Set<string>,
  group: Travelers,
  approved: boolean,
) {
  if (!approved) return []
  const current = new Map<string, CapacityClaim>()
  for (const claim of claims) {
    const capacity = claim.capacity
    if (!options.has(capacity.optionId) || !activeMembers.has(claim.owner) || !validCapacity(capacity))
      continue
    const key = JSON.stringify([claim.owner, capacity.optionId])
    const prior = current.get(key)
    if (
      !prior ||
      prior.updatedAt < claim.updatedAt ||
      (prior.updatedAt === claim.updatedAt && prior.id < claim.id)
    ) {
      current.set(key, claim)
    }
  }
  const eligible = [...current.values()]
  return eligible
    .flatMap((first, position) =>
      eligible.slice(position + 1).flatMap((second) => {
        const a = first.capacity
        const b = second.capacity
        const cash = a.cash + b.cash
        return first.owner !== second.owner &&
          a.optionId === b.optionId &&
          a.flights === b.flights &&
          combinesExactly(a, b, group) &&
          Number.isSafeInteger(cash)
          ? [{ first, second, cash }]
          : []
      }),
    )
    .sort((a, b) => a.cash - b.cash)
}
