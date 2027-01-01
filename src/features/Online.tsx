import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useApp } from '../app/store'
import { Empty, External, Field, Select, entries } from '../app/ui'
import { city } from '../domain/airports'
import { cabins, dateRange, money, passengers, shortDate, timestamp, type Search } from '../domain/model'
import { cloud } from '../lib/cloud'
import {
  cashSearchUrl,
  flightCapabilities,
  flightRegions,
  searchFlights,
  type FlightLeg,
  type FlightMode,
  type FlightOption,
  type FlightSearchRequest,
  type FlightSearchResult,
} from '../lib/flights'
import { encodeSearch } from './SearchBox'
import { AwardResults } from './AwardResults'

const names = {
  flights: 'Voos em dinheiro',
  calendar: 'Calendário de preços',
  explore: 'Explorar destinos',
}
const actionNames = {
  flights: 'Consultar voos',
  calendar: 'Consultar calendário',
  explore: 'Consultar destinos',
}
const resultMessages: Record<FlightSearchResult['status'], string> = {
  ok: '',
  partial: '',
  empty:
    'A fonte não encontrou opções para os parâmetros escolhidos. Experimente outras datas ou aeroportos.',
  not_configured: 'A busca integrada ainda não está configurada.',
  temporary_error: 'Não foi possível consultar a fonte agora. Tente novamente mais tarde.',
  in_progress: 'Já há uma consulta igual em andamento.',
  quota_exhausted: 'O limite de consultas foi atingido.',
  rate_limited: 'Aguarde antes de fazer outra consulta.',
  unsupported: 'A fonte ainda não atende a essa consulta.',
  invalid_request: 'Confira os parâmetros da pesquisa.',
  access_denied: 'Entre na sua conta para consultar passagens.',
}

function FlightTimes({ leg, label }: { leg: FlightLeg; label: string }) {
  const flightLength = leg.minutes ? ` · ${Math.floor(leg.minutes / 60)}h ${leg.minutes % 60}min` : ''
  const departDay = leg.depart.slice(0, 10)
  const arriveDay = leg.arrive.slice(0, 10)
  return (
    <div>
      <b>
        {label} · {leg.from} {leg.depart.slice(11)} → {leg.to} {leg.arrive.slice(11)}
      </b>
      <p className="hint">
        {shortDate(departDay)}
        {arriveDay !== departDay && ` · Chegada em ${shortDate(arriveDay)}`} ·{' '}
        {leg.stops ? `${leg.stops} ${leg.stops === 1 ? 'escala' : 'escalas'}` : 'Direto'}
        {flightLength}
      </p>
    </div>
  )
}

function FlightRow({
  flight,
  busy,
  onSelect,
}: {
  flight: FlightOption
  busy: boolean
  onSelect: (token: string) => void
}) {
  const legs = flight.inbound ? [flight.outbound, flight.inbound] : [flight.outbound]
  return (
    <article className="stack line">
      <div className="between">
        <div>
          <h3>{flight.airline || 'Companhia a confirmar'}</h3>
          <p className="hint">
            {city(flight.outbound.from)} ({flight.outbound.from}) → {city(flight.outbound.to)} (
            {flight.outbound.to})
          </p>
          <p className="hint">{flight.cabin && `${cabins[flight.cabin]} · `}Horários locais</p>
        </div>
        <div>
          <b>
            {flight.unit === 'from' && flight.price !== undefined ? 'A partir de ' : ''}
            {money(flight.price, flight.currency)}
          </b>
          <p className="hint">
            {flight.unit === 'unknown'
              ? 'Unidade a confirmar'
              : flight.unit === 'from'
                ? 'Ida e volta estimada'
                : 'Preço observado'}
          </p>
        </div>
      </div>
      <FlightTimes leg={flight.outbound} label="Ida" />
      {flight.inbound && <FlightTimes leg={flight.inbound} label="Volta" />}
      <details>
        <summary>Trechos e condições</summary>
        {legs.map((leg, index) => (
          <ul
            key={`${index}-${leg.depart}`}
            aria-label={index === 0 ? 'Trechos da ida' : 'Trechos da volta'}
          >
            {leg.segments.map((segment) => (
              <li key={`${segment.number}-${segment.depart}`}>
                <b>
                  {segment.airline} · {segment.number}
                </b>{' '}
                · {segment.from} {segment.depart.slice(11)} → {segment.to} {segment.arrive.slice(11)}
                {segment.operatingAirline && segment.operatingAirline !== segment.airline && (
                  <small> · Operado por {segment.operatingAirline}</small>
                )}
              </li>
            ))}
          </ul>
        ))}
        <p className="hint">{flight.details}</p>
        <p className="hint">Confirme assentos, taxas e bagagem na fonte.</p>
      </details>
      <div className="row">
        {flight.returnToken && (
          <button className="btn" disabled={busy} onClick={() => onSelect(flight.returnToken!)}>
            Consultar volta
          </button>
        )}
        <External url={flight.url}>Ver no Google Voos</External>
        {flight.complete &&
          flight.origin &&
          flight.destination &&
          flight.depart &&
          flight.cabin &&
          flight.adults != null &&
          flight.children != null &&
          flight.infants != null && (
            <Link
              className="more"
              to={
                '/nova' +
                encodeSearch({
                  origins: [flight.origin],
                  destinations: [flight.destination],
                  depart: flight.depart,
                  back: flight.back,
                  adults: flight.adults,
                  children: flight.children,
                  infants: flight.infants,
                  cabin: flight.cabin,
                  flex: 0,
                })
              }
            >
              Registrar valores confirmados
            </Link>
          )}
      </div>
    </article>
  )
}

function OnlineResults({
  s,
  request,
  result,
  busy,
  onSelect,
}: {
  s: Search
  request: FlightSearchRequest
  result: FlightSearchResult
  busy: boolean
  onSelect: (token: string) => void
}) {
  const count = passengers(s)
  const anyResults = result.flights.length + result.calendar.length + result.destinations.length > 0
  const message = result.message || resultMessages[result.status]
  return (
    <div className="stack">
      {message && (
        <p className="hint" role="status">
          {message}
        </p>
      )}
      {result.retryAt && result.status !== 'in_progress' && (
        <p className="hint">Próxima tentativa após {timestamp(result.retryAt)}.</p>
      )}
      {anyResults && (
        <p className="hint">
          {result.cached ? 'Dados em cache' : 'Dados observados'} · {timestamp(result.observedAt)} ·
          Pesquisa para {count} {count === 1 ? 'pessoa' : 'pessoas'}
        </p>
      )}
      {result.flights.map((flight) => (
        <FlightRow key={flight.id} flight={flight} busy={busy} onSelect={onSelect} />
      ))}
      {result.calendar.length > 0 && (
        <div>
          <p className="hint">
            O calendário mostra as datas com preço informado. Consulte os voos para confirmar o
            itinerário.
          </p>
          {result.calendar.map((day) => (
            <div className="between line" key={`${day.depart}/${day.back}`}>
              <div>
                <b>{dateRange(day)}</b>
                <p className="hint">{money(day.priceMinor, day.currency)} indicativos</p>
              </div>
              <Link
                className="btn outline"
                to={'/buscar' + encodeSearch({ ...s, depart: day.depart, back: day.back, flex: 0 })}
              >
                Usar datas
              </Link>
            </div>
          ))}
        </div>
      )}
      {result.destinations.map((option, i) => (
        <div className="stack line" key={`${option.destination}/${option.depart}/${i}`}>
          <div className="between">
            <div>
              <h3>
                {option.destination}
                {option.airport && ` · ${option.airport}`}
              </h3>
              <p className="hint">
                {[option.country, option.depart && dateRange(option), option.airline]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
            <div>
              <b>{money(option.priceMinor, option.currency)}</b>
              <p className="hint">Preço indicativo</p>
            </div>
          </div>
          <div className="row">
            {option.airport && option.depart && (!(request.back || request.duration) || option.back) && (
              <Link
                className="btn outline"
                to={
                  '/buscar' +
                  encodeSearch({
                    ...s,
                    destinations: [option.airport],
                    depart: option.depart,
                    back: option.back,
                    flex: 0,
                  })
                }
              >
                Usar destino
              </Link>
            )}
            <External url={option.url}>Abrir no Google Viagens</External>
          </div>
        </div>
      ))}
      {!anyResults && <External url={cashSearchUrl}>Pesquisar no Google Voos</External>}
    </div>
  )
}

const numberFrom = (value: string) => (value === '' ? undefined : Number(value))

function readFilters(
  event: FormEvent<HTMLFormElement>,
  s: Search,
  mode: FlightMode,
  flexibleExplore: boolean,
) {
  const field = entries(event.currentTarget)
  const stops = field('stops') as '' | '0' | '1' | '2'
  const fromHour = numberFrom(field('fromHour'))
  const toHour = numberFrom(field('toHour'))
  const backHour = numberFrom(field('backHour'))
  const backEndHour = numberFrom(field('backEndHour'))
  const cap = numberFrom(field('budget'))
  return {
    ...s,
    mode,
    depart: flexibleExplore ? '' : s.depart,
    back: flexibleExplore ? undefined : s.back,
    maxStops: stops === '' ? undefined : (Number(stops) as 0 | 1 | 2),
    maxDuration: numberFrom(field('maxDuration')),
    maxPriceMinor: cap && Math.round(cap * 100),
    currency: (field('currency') || 'BRL') as FlightSearchRequest['currency'],
    bags: numberFrom(field('bags')),
    infantsInSeat: numberFrom(field('infantsInSeat')),
    airlines: field('airlines')
      .split(',')
      .map((item) => item.trim().toUpperCase())
      .filter(Boolean),
    departureHours:
      fromHour !== undefined || toHour !== undefined ? [fromHour ?? 0, toHour ?? 23] : undefined,
    returnHours:
      backHour !== undefined || backEndHour !== undefined
        ? [backHour ?? 0, backEndHour ?? 23]
        : undefined,
    duration: ((flexibleExplore && s.back && field('duration')) ||
      undefined) as FlightSearchRequest['duration'],
    month: flexibleExplore ? numberFrom(field('month')) : undefined,
    region: (field('region') || undefined) as FlightSearchRequest['region'],
  } satisfies FlightSearchRequest
}

function OnlineSearch({ s }: { s: Search }) {
  const mode = s.destinations.length === 0 ? 'explore' : s.flex > 0 ? 'calendar' : 'flights'
  const { pathname, search, key } = useLocation()
  const { flightSearchIntent } = useApp()
  const form = useRef<HTMLFormElement>(null)
  const [flexibleExplore, setFlexibleExplore] = useState(mode === 'explore' && s.flex > 0)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<FlightSearchResult>()
  const [request, setRequest] = useState<FlightSearchRequest>()
  const [first, setFirst] = useState<FlightSearchResult>()

  useEffect(() => {
    if (flightSearchIntent.current !== pathname + search || !form.current) return
    flightSearchIntent.current = null
    form.current.requestSubmit()
  }, [flightSearchIntent, key, pathname, search])

  async function run(next: FlightSearchRequest) {
    setBusy(true)
    setResult(undefined)
    setResult(await searchFlights(next))
    setBusy(false)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const next = readFilters(event, s, mode, flexibleExplore)
    setFirst(undefined)
    setRequest(next)
    await run(next)
  }

  async function selectReturn(token: string) {
    if (!request || !result) return
    setFirst(result)
    await run({ ...request, returnToken: token })
  }

  return (
    <section className="panel stack" aria-label="Busca integrada de passagens">
      <div className="between">
        <div>
          <h2>{names[mode]}</h2>
          <p className="hint">Google Voos via SerpApi</p>
        </div>
        {mode !== 'explore' && (
          <button
            className="more"
            type="button"
            onClick={() => {
              const section = document.getElementById('resgates')
              section?.scrollIntoView({ block: 'center' })
              section?.focus({ preventScroll: true })
            }}
          >
            Consultar em milhas
          </button>
        )}
      </div>
      {!cloud ? (
        <Empty>
          <p>
            A busca integrada fica indisponível sem uma conta configurada. Use a pesquisa externa ou
            registre uma cotação.
          </p>
          <External url={cashSearchUrl}>Pesquisar no Google Voos</External>
        </Empty>
      ) : (
        <>
          <form ref={form} onSubmit={submit} className="stack">
            <details>
              <summary>Filtros da consulta</summary>
              <div className="form">
                <Select
                  label="Moeda"
                  name="currency"
                  options={{ BRL: 'Real', USD: 'Dólar dos EUA', EUR: 'Euro', GBP: 'Libra' }}
                />
                <Select
                  label="Escalas"
                  name="stops"
                  defaultValue=""
                  options={{ '': 'Qualquer', 0: 'Direto', 1: 'Até uma', 2: 'Até duas' }}
                />
                <Field
                  label="Orçamento na moeda escolhida"
                  type="number"
                  step="0.01"
                  min={1}
                  max={1000000}
                  name="budget"
                />
                <Field
                  label="Companhias (códigos separados por vírgula)"
                  name="airlines"
                  placeholder="TP, LA"
                  maxLength={35}
                />
                <Field label="Bebês no próprio assento" name="infantsInSeat" type="number" max={8} />
                {mode !== 'calendar' && (
                  <>
                    <Field
                      label="Bagagens de mão solicitadas para o grupo"
                      name="bags"
                      type="number"
                      max={9}
                    />
                    <Field
                      label="Duração máxima do trecho (min)"
                      name="maxDuration"
                      type="number"
                      min={15}
                      max={4320}
                    />
                  </>
                )}
                {mode !== 'explore' && (
                  <>
                    <Field
                      label="Ida a partir das (hora local)"
                      name="fromHour"
                      type="number"
                      max={23}
                    />
                    <Field label="Ida até as (hora local)" name="toHour" type="number" max={23} />
                    {s.back && (
                      <>
                        <Field
                          label="Volta a partir das (hora local)"
                          name="backHour"
                          type="number"
                          max={23}
                        />
                        <Field
                          label="Volta até as (hora local)"
                          name="backEndHour"
                          type="number"
                          max={23}
                        />
                      </>
                    )}
                  </>
                )}
                {mode === 'explore' && (
                  <>
                    <Select
                      label="Região"
                      name="region"
                      options={{
                        '': 'Qualquer lugar',
                        ...Object.fromEntries(
                          Object.entries(flightRegions).map(([key, value]) => [key, value.label]),
                        ),
                      }}
                    />
                    <Select
                      label="Datas"
                      options={{ fixed: 'Usar datas da busca', flexible: 'Datas flexíveis' }}
                      value={flexibleExplore ? 'flexible' : 'fixed'}
                      onChange={(event) => setFlexibleExplore(event.target.value === 'flexible')}
                    />
                    {flexibleExplore && (
                      <>
                        <Select
                          label="Mês de viagem"
                          name="month"
                          defaultValue=""
                          options={{ '': 'Qualquer mês disponível', ...nextMonths() }}
                        />
                        {s.back && (
                          <Select
                            label="Duração da viagem"
                            name="duration"
                            options={{
                              week: 'Uma semana',
                              weekend: 'Fim de semana',
                              two_weeks: 'Duas semanas',
                            }}
                          />
                        )}
                      </>
                    )}
                  </>
                )}
              </div>
            </details>
            <p className="hint">
              A consulta usa uma chamada.{' '}
              {mode === 'flights'
                ? s.back && 'Escolher a volta usa mais uma chamada.'
                : flightCapabilities[mode]}
            </p>
            <div className="row">
              <button className="btn" disabled={busy}>
                {busy ? 'Consultando…' : actionNames[mode]}
              </button>
              {first && !busy && (
                <button
                  className="btn outline"
                  type="button"
                  onClick={() => {
                    setResult(first)
                    setFirst(undefined)
                  }}
                >
                  Voltar às opções de ida
                </button>
              )}
            </div>
          </form>
          {busy && (
            <p className="hint" role="status">
              Consultando o provedor de passagens…
            </p>
          )}
          {result && request && (
            <OnlineResults s={s} request={request} result={result} busy={busy} onSelect={selectReturn} />
          )}
        </>
      )}
      {mode !== 'explore' && (
        <AwardResults search={s} flights={result?.flights ?? []} comparable={!request?.infantsInSeat} />
      )}
    </section>
  )
}

function nextMonths() {
  const now = new Date()
  const formatter = new Intl.DateTimeFormat('pt-BR', { month: 'long' })
  return Object.fromEntries(
    Array.from({ length: 6 }, (_, offset) => {
      const date = new Date(now.getFullYear(), now.getMonth() + offset, 1)
      return [date.getMonth() + 1, formatter.format(date)]
    }),
  )
}

export function Online({ s }: { s: Search }) {
  return <OnlineSearch key={encodeSearch(s)} s={s} />
}
