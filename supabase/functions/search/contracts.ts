import type { Offer, Search } from '../_shared/model.ts'

export type FlightMode = 'flights' | 'calendar' | 'explore'
export type FlightStatus =
  | 'ok'
  | 'partial'
  | 'empty'
  | 'not_configured'
  | 'unsupported'
  | 'quota_exhausted'
  | 'rate_limited'
  | 'in_progress'
  | 'temporary_error'
  | 'invalid_request'
  | 'access_denied'
export type FlightCurrency = 'BRL' | 'USD' | 'EUR' | 'GBP'
export const flightRegions = {
  europe: { label: 'Europa', id: '/m/02j9z' },
  south_america: { label: 'América do Sul', id: '/m/06n3y' },
  north_america: { label: 'América do Norte', id: '/m/059g4' },
  africa: { label: 'África', id: '/m/0dg3n1' },
  asia: { label: 'Ásia', id: '/m/0j0k' },
} as const

export type FlightSearchRequest = Search & {
  mode?: FlightMode
  returnToken?: string
  currency?: FlightCurrency
  maxStops?: 0 | 1 | 2
  bags?: number
  maxPriceMinor?: number
  maxDuration?: number
  airlines?: string[]
  departureHours?: [number, number]
  returnHours?: [number, number]
  calendarEnd?: string
  tripDays?: number
  month?: number
  duration?: 'weekend' | 'week' | 'two_weeks'
  region?: keyof typeof flightRegions
  infantsInSeat?: number
}

export type FlightSegment = {
  from: string
  to: string
  depart: string
  arrive: string
  number: string
  airline: string
  operatingAirline?: string
  cabin?: string
  minutes?: number
}

export type FlightLeg = {
  from: string
  to: string
  depart: string
  arrive: string
  minutes?: number
  stops: number
  airlines: string[]
  segments: FlightSegment[]
  airportChange: boolean
  selfTransfer?: boolean
}

export type FlightOption = Offer & {
  id: string
  outbound: FlightLeg
  inbound?: FlightLeg
  returnToken?: string
}

export type CalendarPrice = {
  depart: string
  back?: string
  priceMinor: number
  currency: FlightCurrency
}

export type ExploreDestination = {
  destination: string
  airport?: string
  country?: string
  depart?: string
  back?: string
  priceMinor: number
  currency: FlightCurrency
  minutes?: number
  stops?: number
  airline?: string
  url: string
}

export type FlightSearchResult = {
  status: FlightStatus
  mode: FlightMode
  observedAt: string
  cached: boolean
  flights: FlightOption[]
  calendar: CalendarPrice[]
  destinations: ExploreDestination[]
  message?: string
  retryAt?: string
}

export type FlightHealth = {
  configured: boolean
  admin: boolean
  monthlyCap?: number
  monthlyUsed?: number
  planningUsed?: number
  renewsAt?: string
  lastAttemptAt?: string
}

export const flightCapabilities = {
  flights:
    'Aeroportos alternativos, preços em quatro moedas e filtros de cabine, passageiros, horários, escalas e bagagens de mão solicitadas. A volta requer outra consulta.',
  calendar:
    'Preços indicativos por data para a rota e o grupo consultado. Escolha uma data para ver itinerários.',
  explore:
    'Preços indicativos por destino. Consulte o itinerário para verificar disponibilidade e condições.',
  limitations:
    'Assentos, franquia de bagagem, taxas e condições de emissão precisam de confirmação na fonte.',
} as const

export function flightMode(request: FlightSearchRequest): FlightMode {
  return (
    request.mode ??
    (request.destinations.length === 0
      ? 'explore'
      : request.flex > 0 && !request.returnToken
        ? 'calendar'
        : 'flights')
  )
}

export function emptyFlightResult(
  mode: FlightMode,
  status: FlightStatus,
  message?: string,
): FlightSearchResult {
  return {
    mode,
    status,
    message,
    observedAt: new Date().toISOString(),
    cached: false,
    flights: [],
    calendar: [],
    destinations: [],
  }
}
