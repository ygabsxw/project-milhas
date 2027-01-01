import { describe, expect, it } from 'vitest'
import { billingPeriod, flightProviderConfig } from '../supabase/functions/search/budget'
import type { FlightSearchRequest } from '../supabase/functions/search/contracts'
import { queryDigest, returnCursors } from '../supabase/functions/search/cursor'
import { parseSearchRequest } from '../supabase/functions/search/request'
import { flightQuery, normalizeSerpApi, serpApiProvider } from '../supabase/functions/search/serpapi'

const today = '2027-01-01'
const startTime = Date.parse('2027-01-01T12:30:00Z')
const context = { today, startedAt: startTime }
const query: FlightSearchRequest = {
  origins: ['GRU'],
  destinations: ['LIS'],
  depart: '2027-02-04',
  adults: 1,
  children: 0,
  infants: 0,
  flex: 0,
  cabin: 'economy',
}

const outbound = {
  flights: [
    {
      departure_airport: { id: 'GRU', time: '2027-02-04 10:00' },
      arrival_airport: { id: 'LIS', time: '2027-02-05 00:00' },
      airline: 'Companhia sintética',
      travel_class: 'Economy',
      flight_number: 'XX 0100',
      duration: 600,
    },
  ],
  total_duration: 600,
  price: 2_999,
}
const inbound = {
  flights: [
    {
      departure_airport: { id: 'LIS', time: '2027-02-10 18:00' },
      arrival_airport: { id: 'GRU', time: '2027-02-11 00:00' },
      airline: 'Companhia sintética',
      travel_class: 'Economy',
      flight_number: 'XX 0101',
      duration: 600,
    },
  ],
  total_duration: 600,
  price: 3_005.5,
}
const fixture = {
  search_metadata: {
    status: 'Success',
    created_at: '2027-01-01 12:00:00 UTC',
    google_flights_url: 'https://www.google.com/travel/flights?hl=pt-BR',
  },
  search_parameters: { currency: 'BRL' },
}

describe('Contrato SerpApi com dados sintéticos', () => {
  it('normaliza filtros e aeroportos, preserva moeda e protege a composição de passageiros', () => {
    const validated = parseSearchRequest(
      {
        ...query,
        adults: 2,
        children: 1,
        infants: 2,
        infantsInSeat: 1,
        origins: ['VCP', 'gru', 'GRU'],
        maxStops: 0,
        bags: 4,
        airlines: ['tp'],
        departureHours: [8, 18],
        currency: 'EUR',
      },
      today,
    )
    if (!validated.request) throw Error(validated.error)
    const params = flightQuery(validated.request, today)
    expect(Object.fromEntries(params)).toMatchObject({
      engine: 'google_flights',
      departure_id: 'GRU,VCP',
      arrival_id: 'LIS',
      currency: 'EUR',
      type: '2',
      adults: '2',
      children: '1',
      infants_on_lap: '2',
      infants_in_seat: '1',
      stops: '1',
      bags: '4',
      include_airlines: 'TP',
      outbound_times: '8,18',
    })
    expect(parseSearchRequest({ ...query, infants: 2 }, today).request).toBeUndefined()
    expect(parseSearchRequest({ ...query, depart: '2027-02-29' }, today).request).toBeUndefined()
    expect(parseSearchRequest({ ...query, destinations: ['GRU'] }, today).request).toBeUndefined()
    expect(parseSearchRequest({ ...query, api_key: 'not-accepted' }, today).request).toBeUndefined()
  })

  it('consulta São Paulo e Miami por região e conserva o aeroporto e a companhia de cada opção', async () => {
    const validated = parseSearchRequest(
      {
        ...query,
        origins: ['GRU', 'CGH', 'VCP'],
        destinations: ['MIA', 'FLL'],
      },
      today,
    )
    if (!validated.request) throw Error(validated.error)
    const params = flightQuery(validated.request, today)
    expect(params.get('departure_id')).toBe('CGH,GRU,VCP')
    expect(params.get('arrival_id')).toBe('FLL,MIA')
    expect(params.has('stops')).toBe(false)

    const floridaFlight = (from: string, to: string, airline: string) => ({
      ...outbound,
      flights: [
        {
          ...outbound.flights[0],
          departure_airport: { ...outbound.flights[0].departure_airport, id: from },
          arrival_airport: { ...outbound.flights[0].arrival_airport, id: to },
          airline,
        },
      ],
    })
    const result = await normalizeSerpApi(
      {
        ...fixture,
        best_flights: [
          floridaFlight('VCP', 'FLL', 'Azul'),
          floridaFlight('GRU', 'MIA', 'Outra companhia'),
        ],
        other_flights: [floridaFlight('VCP', 'PBI', 'Fora da região')],
      },
      validated.request,
      context,
    )
    expect(result.flights).toMatchObject([
      { origin: 'VCP', destination: 'FLL', airline: 'Azul' },
      { origin: 'GRU', destination: 'MIA', airline: 'Outra companhia' },
    ])
  })

  it('guarda o valor em centavos e a hora observada sem atribuir total ao grupo ou presumir bagagem', async () => {
    const result = await normalizeSerpApi(
      { ...fixture, best_flights: [outbound], other_flights: [outbound] },
      { ...query, adults: 4 },
      context,
    )
    expect(result).toMatchObject({
      status: 'partial',
      cached: true,
      observedAt: '2027-01-01T12:00:00.000Z',
    })
    expect(result.flights).toHaveLength(1)
    expect(result.flights[0]).toMatchObject({
      price: 299_900,
      currency: 'BRL',
      adults: 4,
      complete: true,
      unit: 'unknown',
      departureTime: '10:00',
      arrivalTime: '00:00',
      duration: 600,
      freshness: 'cached',
    })
    expect(result.flights[0].seats).toBeUndefined()
    expect(result.flights[0].bags).toBeUndefined()
    expect(result.flights[0].fees).toBeUndefined()
  })

  it('consulta a volta pelo token da ida e usa o preço retornado uma única vez', async () => {
    const request = { ...query, back: '2027-02-10' }
    const hash = await queryDigest(flightQuery(request, today))
    const secret = 'fixture-signing-key-for-tests-only'
    const cursor = await returnCursors(secret, 'member-A', hash, startTime)
    const rows = {
      ...fixture,
      best_flights: [{ ...outbound, departure_token: 'synthetic-source-token' }],
    }
    const first = await normalizeSerpApi(rows, request, { ...context, makeReturnToken: cursor.create })
    expect(first.flights[0]).toMatchObject({ price: 299_900, unit: 'from', complete: false })
    const token = first.flights[0].returnToken!
    const selected = await cursor.read(token)
    expect(selected?.token).toBe('synthetic-source-token')
    expect(await (await returnCursors(secret, 'member-B', hash, startTime)).read(token)).toBeUndefined()
    expect(
      await (await returnCursors(secret, 'member-A', 'other-query', startTime)).read(token),
    ).toBeUndefined()
    expect(
      await (await returnCursors(secret, 'member-A', hash, startTime + 1_200_001)).read(token),
    ).toBeUndefined()
    const [body, signature] = token.split('.')
    const tampered = (body[0] === 'a' ? 'b' : 'a') + body.slice(1) + '.' + signature
    expect(await cursor.read(tampered)).toBeUndefined()

    expect(flightQuery(request, today, selected?.token).get('departure_token')).toBe(
      'synthetic-source-token',
    )
    const returning = await normalizeSerpApi({ ...fixture, best_flights: [inbound] }, request, {
      ...context,
      selected,
    })
    expect(returning.flights[0]).toMatchObject({
      complete: true,
      unit: 'total',
      price: 300_550,
      duration: 600,
      outbound: { from: 'GRU', to: 'LIS' },
      inbound: { from: 'LIS', to: 'GRU' },
    })
  })

  it('usa o calendário para datas flexíveis e preserva lacunas de preço', async () => {
    const request = { ...query, back: '2027-02-10', flex: 3, bags: 1 }
    expect(Object.fromEntries(flightQuery(request, today))).toMatchObject({
      engine: 'google_flights_calendar',
      date_range_start: '2027-02-01',
      date_range_end: '2027-02-07',
      round_trip_days: '6',
    })
    expect(flightQuery(request, today).get('bags')).toBeNull()
    const calendar = await normalizeSerpApi(
      {
        ...fixture,
        prices: [
          { outbound_date: '2027-02-04', return_date: '2027-02-10', price: 3_009 },
          { outbound_date: '2027-02-05', return_date: '2027-02-10', price: null },
          { outbound_date: '2027-03-05', return_date: '2027-03-10', price: 1_000 },
        ],
      },
      request,
      context,
    )
    expect(calendar.calendar).toEqual([
      { depart: '2027-02-04', back: '2027-02-10', currency: 'BRL', priceMinor: 300_900 },
    ])
  })

  it('explora regiões e datas flexíveis com orçamento sem forjar resultados', async () => {
    const request: FlightSearchRequest = {
      ...query,
      destinations: [],
      depart: '',
      duration: 'week',
      region: 'europe',
      month: 2,
      maxPriceMinor: 200_000,
    }
    expect(Object.fromEntries(flightQuery(request, today))).toMatchObject({
      engine: 'google_travel_explore',
      arrival_area_id: '/m/02j9z',
      type: '1',
      travel_mode: '1',
      travel_duration: '2',
      month: '2',
      max_price: '2000',
    })
    const explore = await normalizeSerpApi(
      {
        ...fixture,
        destinations: [
          {
            name: 'Lisboa',
            country: 'Portugal',
            destination_airport: { code: 'LIS' },
            flight_price: 1_999.17,
            link: 'https://evil.example/',
          },
          { name: 'Roma', destination_airport: { code: 'FCO' }, flight_price: 3_000 },
        ],
      },
      request,
      context,
    )
    expect(explore.destinations).toMatchObject([
      {
        destination: 'Lisboa',
        airport: 'LIS',
        priceMinor: 199_917,
        url: 'https://www.google.com/travel/explore?hl=pt-BR',
      },
    ])
  })

  it('distingue falhas do provedor, quota, moeda inconclusiva e vazio', async () => {
    const provider = serpApiProvider('fixture-credential')
    const search = (response: Response) =>
      provider.search(query, flightQuery(query, today), context, async (input, options) => {
        expect(new URL(String(input)).origin).toBe('https://serpapi.com')
        expect(options?.redirect).toBe('error')
        return response
      })
    expect((await search(new Response('fixture', { status: 429 }))).status).toBe('quota_exhausted')
    expect((await search(new Response('fixture', { status: 401 }))).status).toBe('not_configured')
    expect((await search(new Response('invalid JSON'))).status).toBe('temporary_error')
    expect((await search(Response.json(fixture))).status).toBe('empty')
    expect(
      (await search(Response.json({ ...fixture, search_parameters: { currency: 'USD' } }))).status,
    ).toBe('temporary_error')
  })
})

describe('Configuração do orçamento', () => {
  it('ajusta renovação no último dia de fevereiro e respeita horário UTC', () => {
    const anchor = new Date('2026-12-31T15:20:10Z')
    expect(billingPeriod(anchor, new Date('2027-02-28T15:20:09Z'))).toEqual({
      start: '2027-01-31T15:20:10.000Z',
      end: '2027-02-28T15:20:10.000Z',
    })
    expect(billingPeriod(anchor, new Date('2027-02-28T15:20:10Z'))).toEqual({
      start: '2027-02-28T15:20:10.000Z',
      end: '2027-03-31T15:20:10.000Z',
    })
  })

  it('fica inativa sem configuração e limita a capacidade ao Free', () => {
    const env: Record<string, string> = {
      SERPAPI_KEY: 'fixture',
      SERPAPI_CURSOR_SECRET: 'fixture-separate-secret-for-cursor',
      SERPAPI_MONTHLY_CAP: '251',
      SERPAPI_BILLING_ANCHOR: '2026-12-29T00:00:00Z',
    }
    expect(flightProviderConfig((key) => env[key])).toBeNull()
    env.SERPAPI_MONTHLY_CAP = '250'
    expect(flightProviderConfig((key) => env[key], new Date('2027-01-01'))).toMatchObject({
      monthlyCap: 250,
      cacheSeconds: 0,
    })
  })
})
