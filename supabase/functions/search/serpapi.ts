import {
  emptyFlightResult,
  flightMode,
  flightRegions,
  type FlightLeg,
  type FlightOption,
  type FlightSearchRequest,
  type FlightSearchResult,
  type FlightSegment,
} from './contracts.ts'
import { calendarWindow, isLocalDate } from './request.ts'

const source = 'Google Voos via SerpApi'
const googleFlights = 'https://www.google.com/travel/flights?hl=pt-BR'
const googleExplore = 'https://www.google.com/travel/explore?hl=pt-BR'
type RecordObject = Record<string, unknown>

export type ProviderContext = {
  startedAt: number
  today: string
  selected?: { token: string; leg: FlightLeg }
  makeReturnToken?: (token: string, leg: FlightLeg) => Promise<string>
}

interface FlightsProvider {
  id: string
  query(request: FlightSearchRequest, today: string, departureToken?: string): URLSearchParams
  search(
    request: FlightSearchRequest,
    params: URLSearchParams,
    context: ProviderContext,
    fetcher?: typeof fetch,
  ): Promise<FlightSearchResult>
}

export function flightQuery(
  request: FlightSearchRequest,
  today: string,
  departureToken?: string,
): URLSearchParams {
  const mode = flightMode(request)
  const roundTrip = Boolean(request.back || (mode === 'explore' && !request.depart && request.duration))
  const params = new URLSearchParams({
    engine: {
      flights: 'google_flights',
      calendar: 'google_flights_calendar',
      explore: 'google_travel_explore',
    }[mode],
    departure_id: request.origins.join(','),
    gl: 'br',
    hl: mode === 'calendar' ? 'pt' : 'pt-br',
    currency: request.currency ?? 'BRL',
    type: roundTrip ? '1' : '2',
    travel_class: { economy: '1', premium: '2', business: '3', first: '4' }[request.cabin],
    adults: String(request.adults),
    children: String(request.children),
    infants_in_seat: String(request.infantsInSeat ?? 0),
    infants_on_lap: String(request.infants),
  })
  const set = (key: string, value?: string | number) => {
    if (value !== undefined && value !== '') params.set(key, String(value))
  }
  set('arrival_id', request.destinations.join(','))
  if (request.maxStops !== undefined) set('stops', request.maxStops + 1)
  set('include_airlines', request.airlines?.join(','))
  if (mode === 'calendar') {
    const window = calendarWindow(request, today)
    set('date_range_start', window.start)
    set('date_range_end', window.end)
    if (roundTrip) set('round_trip_days', window.length)
  } else {
    set('outbound_date', request.depart)
    set('return_date', request.back)
    set('bags', request.bags)
    set('max_duration', request.maxDuration)
    if (request.maxPriceMinor !== undefined) set('max_price', Math.ceil(request.maxPriceMinor / 100))
  }
  if (mode !== 'explore') {
    set('outbound_times', request.departureHours?.join(','))
    if (roundTrip) set('return_times', request.returnHours?.join(','))
  }
  if (mode === 'flights') set('departure_token', departureToken)
  if (mode === 'explore') {
    set('travel_mode', 1)
    set('arrival_area_id', request.region ? flightRegions[request.region].id : undefined)
    if (!request.depart) {
      set('month', request.month)
      if (request.duration)
        set('travel_duration', { weekend: 1, week: 2, two_weeks: 3 }[request.duration])
    }
  }
  return params
}

function obj(value: unknown): RecordObject {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as RecordObject) : {}
}

function arr(value: unknown, limit: number): unknown[] {
  return Array.isArray(value) ? value.slice(0, limit) : []
}

function shortText(value: unknown, max = 120) {
  return typeof value === 'string' && value.trim() && value.length <= max ? value.trim() : undefined
}

function airportCode(value: unknown) {
  return typeof value === 'string' && /^[A-Z]{3}$/.test(value) ? value : undefined
}

function localTime(value: unknown) {
  return typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2} [0-2]\d:[0-5]\d$/.test(value) &&
    isLocalDate(value.slice(0, 10)) &&
    Number(value.slice(11, 13)) < 24
    ? value.replace(' ', 'T')
    : undefined
}

function flightDate(value: unknown) {
  return typeof value === 'string' && isLocalDate(value) ? value : undefined
}

function smallInt(value: unknown) {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 10_080
    ? value
    : undefined
}

function minor(value: unknown) {
  if (typeof value !== 'number') return undefined
  const match = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(String(value))
  if (!match) return undefined
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
}

function safeGoogleUrl(value: unknown, fallback: string) {
  try {
    const url = new URL(shortText(value, 4096) ?? '')
    if (
      url.origin === 'https://www.google.com' &&
      !url.username &&
      !url.password &&
      /^\/travel\/(?:flights|explore)(?:\/|$)/.test(url.pathname)
    )
      return url.href
  } catch {
    /* A fonte pode omitir o link. */
  }
  return fallback
}

function segment(item: unknown): FlightSegment | undefined {
  const data = obj(item)
  const departureAirport = obj(data.departure_airport)
  const arrivalAirport = obj(data.arrival_airport)
  const from = airportCode(departureAirport.id)
  const to = airportCode(arrivalAirport.id)
  const depart = localTime(departureAirport.time)
  const arrive = localTime(arrivalAirport.time)
  const number = shortText(data.flight_number, 20)
  const airline = shortText(data.airline)
  if (!from || !to || !depart || !arrive || !number || !airline) return undefined
  return {
    from,
    to,
    depart,
    arrive,
    number,
    airline,
    cabin: shortText(data.travel_class),
    operatingAirline: shortText(data.plane_and_crew_by),
    minutes: smallInt(data.duration),
  }
}

function parseLeg(data: RecordObject): FlightLeg | undefined {
  if (!Array.isArray(data.flights) || !data.flights.length || data.flights.length > 8) return undefined
  const legs = data.flights.map(segment)
  if (legs.some((leg) => leg === undefined)) return undefined
  const segments = legs as FlightSegment[]
  const first = segments[0]
  const last = segments[segments.length - 1]
  return {
    from: first.from,
    to: last.to,
    depart: first.depart,
    arrive: last.arrive,
    minutes: smallInt(data.total_duration),
    stops: segments.length - 1,
    airlines: [...new Set(segments.map((item) => item.operatingAirline ?? item.airline))],
    segments,
    airportChange: segments.some((item, i) => i > 0 && segments[i - 1].to !== item.from),
    selfTransfer: typeof data.self_transfer === 'boolean' ? data.self_transfer : undefined,
  }
}

function flightTimes(metadata: RecordObject, startedAt: number) {
  const providerTime = shortText(metadata.created_at, 35)
  const exactTime =
    providerTime && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} UTC$/.test(providerTime)
      ? Date.parse(providerTime.replace(' ', 'T').replace(' UTC', 'Z'))
      : NaN
  const observed = Number.isFinite(exactTime) && exactTime <= Date.now() + 5_000 ? exactTime : startedAt
  return { observedAt: new Date(observed).toISOString(), cached: observed < startedAt - 5_000 }
}

async function makeFlightOptions(
  data: RecordObject,
  request: FlightSearchRequest,
  context: ProviderContext,
  result: FlightSearchResult,
) {
  const entries = [...arr(data.best_flights, 40), ...arr(data.other_flights, 80)]
  const seen = new Set<string>()
  const flights: FlightOption[] = []
  const fallbackUrl = safeGoogleUrl(obj(data.search_metadata).google_flights_url, googleFlights)
  const passengers = request.adults + request.children + request.infants + (request.infantsInSeat ?? 0)
  for (const entry of entries) {
    const row = obj(entry)
    const leg = parseLeg(row)
    if (!leg) continue
    const inbound = context.selected ? leg : undefined
    const outbound = context.selected?.leg ?? leg
    if (
      !request.origins.includes(outbound.from) ||
      !request.destinations.includes(outbound.to) ||
      outbound.depart.slice(0, 10) !== request.depart ||
      (inbound &&
        (!request.destinations.includes(inbound.from) ||
          !request.origins.includes(inbound.to) ||
          inbound.depart.slice(0, 10) !== request.back))
    )
      continue
    const segments = [...outbound.segments, ...(inbound?.segments ?? [])]
    const id = segments
      .map((item) => [item.depart, item.arrive, item.from, item.to, item.number].join(':'))
      .join('/')
    if (seen.has(id)) continue
    seen.add(id)
    const complete = !request.back || Boolean(inbound)
    const sourceToken = shortText(row.departure_token, 3000)
    const returnToken =
      !complete && sourceToken && context.makeReturnToken
        ? await context.makeReturnToken(sourceToken, outbound)
        : undefined
    const airline = [...new Set([...outbound.airlines, ...(inbound?.airlines ?? [])])].join(', ')
    const price = minor(row.price)
    if (price !== undefined && request.maxPriceMinor !== undefined && price > request.maxPriceMinor)
      continue
    const needsConfirmation = [
      inbound && outbound.to !== inbound.from && 'A volta sai de outro aeroporto',
      (outbound.airportChange || inbound?.airportChange) && 'Há troca de aeroporto na conexão',
      (outbound.selfTransfer || inbound?.selfTransfer) && 'Há conexão por conta própria',
    ].filter(Boolean)
    flights.push({
      id,
      outbound,
      inbound,
      returnToken,
      complete,
      airline,
      title: `${outbound.from} → ${outbound.to}`,
      category: 'flight',
      source,
      url: fallbackUrl,
      kind: 'quote',
      freshness: result.cached ? 'cached' : 'live_observed',
      observedAt: result.observedAt,
      origin: outbound.from,
      destination: outbound.to,
      depart: request.depart,
      back: request.back,
      cabin: request.cabin,
      adults: request.adults,
      children: request.children,
      infants: request.infants + (request.infantsInSeat ?? 0),
      departureTime: outbound.depart.slice(11),
      arrivalTime: outbound.arrive.slice(11),
      duration: outbound.minutes,
      stops: Math.max(outbound.stops, inbound?.stops ?? 0),
      segments: segments.map(
        (item) =>
          `${item.number} · ${item.from} ${item.depart.replace('T', ' ')} → ${item.to} ${item.arrive.replace('T', ' ')}`,
      ),
      price,
      currency: request.currency ?? 'BRL',
      unit: !complete ? 'from' : passengers === 1 ? 'total' : 'unknown',
      details: [
        ...needsConfirmation,
        !complete
          ? 'Preço indicativo de ida e volta. Escolha a volta para verificar o itinerário completo.'
          : passengers > 1
            ? 'Confira na fonte a unidade do preço e os lugares para o grupo.'
            : 'Confira a tarifa e as condições de emissão na fonte.',
      ].join('. '),
    })
  }
  return flights
}

export async function normalizeSerpApi(
  raw: unknown,
  request: FlightSearchRequest,
  context: ProviderContext,
): Promise<FlightSearchResult> {
  const mode = flightMode(request)
  const result = emptyFlightResult(mode, 'empty')
  const data = obj(raw)
  const metadata = obj(data.search_metadata)
  Object.assign(result, flightTimes(metadata, context.startedAt))
  if (data.error) {
    if (
      typeof data.error === 'string' &&
      /(?:hasn.t returned any results|no results found|no flights found)/i.test(data.error)
    )
      return result
    return { ...result, status: 'temporary_error', message: 'O provedor não concluiu a consulta.' }
  }
  if (metadata.status !== 'Success')
    return { ...result, status: 'temporary_error', message: 'A resposta do provedor veio incompleta.' }
  const currency = request.currency ?? 'BRL'
  const reportedCurrency = obj(data.search_parameters).currency
  if (reportedCurrency !== currency)
    return { ...result, status: 'temporary_error', message: 'A moeda da resposta não foi confirmada.' }
  if (mode === 'flights') {
    result.flights = await makeFlightOptions(data, request, context, result)
    const hasRawFlights = arr(data.best_flights, 1).length || arr(data.other_flights, 1).length
    if (result.flights.length) {
      result.status = result.flights.some(
        (item) => !item.complete || item.unit === 'unknown' || item.price === undefined,
      )
        ? 'partial'
        : 'ok'
      if (request.back && !context.selected)
        result.message =
          'Escolha a ida para consultar as opções de volta. A próxima consulta usa uma chamada adicional.'
    } else if (hasRawFlights) {
      result.status = 'partial'
      result.message =
        'O provedor retornou opções sem informações suficientes para identificar os trechos.'
    }
    return result
  }
  if (mode === 'calendar') {
    const { start, end } = calendarWindow(request, context.today)
    const rawPrices = arr(data.prices, 220)
    for (const entry of rawPrices) {
      const row = obj(entry)
      const depart = flightDate(row.outbound_date)
      const back = request.back ? flightDate(row.return_date) : undefined
      const priceMinor = minor(row.price)
      if (
        priceMinor === undefined ||
        !depart ||
        depart < start ||
        depart > end ||
        (request.back && (!back || back < depart)) ||
        (request.maxPriceMinor !== undefined && priceMinor > request.maxPriceMinor)
      )
        continue
      result.calendar.push({ depart, back, priceMinor, currency })
    }
    result.calendar.sort((a, b) => a.depart.localeCompare(b.depart))
    if (result.calendar.length) {
      result.status = 'partial'
      result.message =
        'Estimativas por data. Faça uma busca com datas fixas para consultar voos. O calendário não verifica bagagem de mão nem duração.'
    }
    return result
  }
  const rawDestinations = arr(data.destinations, 100)
  for (const entry of rawDestinations) {
    const row = obj(entry)
    const priceMinor = minor(row.flight_price)
    const destination = shortText(row.name)
    if (
      !destination ||
      priceMinor === undefined ||
      (request.maxPriceMinor !== undefined && priceMinor > request.maxPriceMinor)
    )
      continue
    result.destinations.push({
      destination,
      priceMinor,
      currency,
      airport: airportCode(obj(row.destination_airport).code),
      country: shortText(row.country),
      depart: flightDate(row.start_date),
      back: request.back || (!request.depart && request.duration) ? flightDate(row.end_date) : undefined,
      minutes: smallInt(row.flight_duration),
      stops: smallInt(row.number_of_stops),
      airline: shortText(row.airline),
      url: safeGoogleUrl(row.link, googleExplore),
    })
  }
  result.destinations.sort((a, b) => a.priceMinor - b.priceMinor)
  if (result.destinations.length) {
    result.status = 'partial'
    result.message =
      'Preços indicativos. Consulte datas e aeroportos na fonte para confirmar o itinerário e o preço do grupo.'
  }
  return result
}

export function serpApiProvider(apiKey: string): FlightsProvider {
  return {
    id: 'serpapi',
    query: flightQuery,
    async search(request, params, context, fetcher = fetch) {
      const mode = flightMode(request)
      try {
        const url = new URL('https://serpapi.com/search.json')
        url.search = params.toString()
        url.searchParams.set('api_key', apiKey)
        const response = await fetcher(url, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(14_000),
          redirect: 'error',
        })
        if (response.status === 429) {
          return emptyFlightResult(
            mode,
            'quota_exhausted',
            'O provedor bloqueou temporariamente novas consultas por limite de uso.',
          )
        }
        if (response.status === 401 || response.status === 403) {
          return emptyFlightResult(
            mode,
            'not_configured',
            'A credencial do provedor precisa ser verificada.',
          )
        }
        if (!response.ok)
          return emptyFlightResult(mode, 'temporary_error', 'O provedor está indisponível no momento.')
        const body = response.body?.getReader()
        const decoder = new TextDecoder()
        let length = 0
        const parts: string[] = []
        if (body) {
          for (;;) {
            const { done, value } = await body.read()
            if (done) break
            length += value.byteLength
            if (length > 1_500_000) {
              await body.cancel()
              return emptyFlightResult(
                mode,
                'temporary_error',
                'A resposta do provedor ultrapassou o tamanho esperado.',
              )
            }
            parts.push(decoder.decode(value, { stream: true }))
          }
        }
        parts.push(decoder.decode())
        return await normalizeSerpApi(JSON.parse(parts.join('')), request, context)
      } catch {
        return emptyFlightResult(
          mode,
          'temporary_error',
          'A consulta ao provedor falhou ou excedeu o tempo de espera.',
        )
      }
    },
  }
}
