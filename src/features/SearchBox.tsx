import {
  ArrowLeftRight,
  CalendarDays,
  ChevronDown,
  Compass,
  PlaneLanding,
  PlaneTakeoff,
  Search as Magnify,
  UsersRound,
} from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  airportName,
  airportRegion,
  airportRegions,
  airportsValid,
  cities,
  city,
} from '../domain/airports'
import {
  cabins,
  dateRange,
  defaultSearch,
  isoDay,
  norm,
  passengers,
  split,
  type Search,
} from '../domain/model'
import { demo, useApp } from '../app/store'
import { Field, Modal, Select, entries } from '../app/ui'
type Panel = 'origins' | 'destinations' | 'dates' | 'people'
const airportLimit = 5

function AirportPicker({
  value,
  onDone,
  origin,
}: {
  value: string[]
  onDone: (codes: string[]) => void
  origin: boolean
}) {
  const [query, set] = useState('')
  const [codes, choose] = useState(value)
  const term = norm(query)
  const regions = airportRegions.filter(({ name, aliases, codes }) =>
    norm([name, aliases, ...codes].join(' ')).includes(term),
  )
  const airports = Object.keys(cities).filter((code) =>
    norm([code, city(code), airportName(code)].join(' ')).includes(term),
  )
  if (term && regions.length) {
    for (const region of regions)
      for (const code of region.codes) if (!airports.includes(code)) airports.push(code)
  }
  if (!airports.length && /^[a-z]{3}$/i.test(term)) airports.push(term.toUpperCase())

  return (
    <div className="stack">
      <Field
        autoFocus
        label="Cidade ou aeroporto"
        placeholder="Ex. Miami, Viracopos ou VCP"
        value={query}
        onChange={(e) => set(e.target.value)}
      />
      <div className="row">
        {codes.map((c) => (
          <button
            className="chip on"
            aria-label={'Remover ' + c}
            key={c}
            onClick={() => choose(codes.filter((v) => c !== v))}
          >
            {c} ×
          </button>
        ))}
        {!origin && (
          <button className="chip" onClick={() => onDone([])}>
            Qualquer lugar
          </button>
        )}
      </div>
      <div className="airport-list">
        {regions.map((region) => (
          <div className="line" key={region.name}>
            <button className="airport-choice" onClick={() => onDone(region.codes)}>
              <b>{region.name}</b>
              <small>{region.codes.join(' · ')} · Aeroportos da região</small>
            </button>
          </div>
        ))}
        {airports.map((c) => (
          <div className="between line" key={c}>
            <button className="airport-choice" onClick={() => onDone([c])}>
              <b>{airportName(c)}</b>
              <small>{city(c) === airportName(c) ? c : city(c) + ' · ' + c}</small>
            </button>
            <button
              className="more"
              aria-label={'Incluir ' + c + ' na seleção'}
              disabled={codes.includes(c) || codes.length >= airportLimit}
              onClick={() => {
                choose([...codes, c])
                set('')
              }}
            >
              + Incluir
            </button>
          </div>
        ))}
        {!airports.length && (
          <p className="hint">Nenhum aeroporto encontrado. Experimente o código de três letras.</p>
        )}
      </div>
      {codes.length >= airportLimit && <small>Limite de {airportLimit} aeroportos por seleção.</small>}
      <button className="btn" disabled={origin && !codes.length} onClick={() => onDone(codes)}>
        Aplicar seleção
      </button>
    </div>
  )
}
export function encodeSearch(s: Search) {
  return (
    '?' +
    new URLSearchParams(
      Object.entries(s)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [k, String(v)]),
    )
  )
}
export function decodeSearch(query: string, initial: Search) {
  const q = new URLSearchParams(query)
  if (!q.has('depart')) return initial
  const list = (name: string) => split(q.get(name) ?? '')
  const n = (name: string) => Math.max(0, Math.min(99, Math.trunc(Number(q.get(name))) || 0))
  const s: Search = {
    origins: list('origins'),
    destinations: list('destinations'),
    depart: q.get('depart')!,
    back: q.get('back') || undefined,
    adults: n('adults'),
    children: n('children'),
    infants: n('infants'),
    cabin: q.get('cabin') as Search['cabin'],
    flex: n('flex'),
  }
  return s.origins.length &&
    airportsValid([...s.origins, ...s.destinations]) &&
    Object.hasOwn(cabins, s.cabin) &&
    s.adults &&
    Number.isFinite(Date.parse(s.depart))
    ? s
    : initial
}
export function SearchBox({ initial }: { initial?: Search }) {
  const { profile, save, flash, flightSearchIntent } = useApp()
  const [s, set] = useState(initial ?? defaultSearch(profile.airports, demo))
  const [panel, open] = useState<Panel>()
  const close = () => open(undefined)
  const nav = useNavigate()
  const count = passengers(s)
  const airport = (p: 'origins' | 'destinations') => {
    const codes = s[p]
    const [code] = codes
    const region = airportRegion(codes)
    const label =
      region?.name ?? (codes.length > 1 ? 'Vários aeroportos' : code ? airportName(code) : city())
    return (
      <button className="segment" onClick={() => open(p)}>
        {p === 'origins' ? <PlaneTakeoff /> : <PlaneLanding />}
        <span>
          <small>{p === 'origins' ? 'Origem' : 'Destino'}</small>
          <b>{label}</b> {!!codes.length && <em>{codes.join(', ')}</em>}
        </span>
      </button>
    )
  }
  return (
    <div className="searchbox">
      <div className="between tools">
        <div className="row">
          <select
            aria-label="Tipo de viagem"
            value={s.back ? 'both' : 'one'}
            onChange={(e) => set({ ...s, back: e.target.value === 'both' ? s.depart : undefined })}
          >
            <option value="both">Ida e volta</option>
            <option value="one">Só ida</option>
          </select>
          <button onClick={() => open('people')}>
            {cabins[s.cabin]} <ChevronDown size={15} />
          </button>
        </div>
        <Link to="/buscar/explorar" className="more">
          <Compass size={17} />
          Explorar destinos
        </Link>
      </div>
      <div className="searchgrid">
        <div className="routepair">
          {airport('origins')}
          <button
            aria-label="Inverter rota"
            disabled={!s.destinations.length}
            className="icon swap"
            onClick={() => set({ ...s, origins: s.destinations, destinations: s.origins })}
          >
            <ArrowLeftRight />
          </button>
          {airport('destinations')}
        </div>
        <button className="segment" onClick={() => open('dates')}>
          <CalendarDays />
          <span>
            <small>{s.back ? 'Ida e volta' : 'Data de ida'}</small>
            <b>
              {dateRange(s)}
              {s.flex ? ' ±' + s.flex : ''}
            </b>
          </span>
        </button>
        <button className="segment" onClick={() => open('people')}>
          <UsersRound />
          <span>
            <small>Passageiros</small>
            <b>
              {count} {count === 1 ? 'pessoa' : 'pessoas'}
            </b>
          </span>
        </button>
        <button
          className="btn primary"
          onClick={() => {
            if (
              s.depart < isoDay() ||
              s.origins.some((c) => s.destinations.includes(c)) ||
              Math.max(s.origins.length, s.destinations.length) > airportLimit
            )
              return flash('Confira as datas e escolha aeroportos diferentes.')
            const url = (s.destinations.length ? '/buscar' : '/buscar/explorar') + encodeSearch(s)
            if (!demo) flightSearchIntent.current = url
            void save('search', s)
            nav(url)
          }}
        >
          <Magnify size={20} />
          Buscar
        </button>
      </div>
      {panel && (
        <Modal
          title={
            {
              origins: 'De onde você sai?',
              destinations: 'Para onde vai?',
              dates: 'Datas da viagem',
              people: 'Passageiros e cabine',
            }[panel]
          }
          close={close}
        >
          {panel === 'origins' || panel === 'destinations' ? (
            <AirportPicker
              origin={panel === 'origins'}
              value={s[panel]}
              onDone={(codes) => {
                set({ ...s, [panel]: codes })
                close()
              }}
            />
          ) : (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault()
                const f = entries(e.currentTarget)
                if (panel === 'dates') {
                  if (f('back') && f('back') < f('depart'))
                    return flash('A volta deve ser depois da ida.')
                  set({ ...s, depart: f('depart'), back: f('back') || undefined, flex: +f('flex') })
                } else {
                  if (+f('infants') > +f('adults')) return flash('É necessário um adulto por bebê.')
                  set({
                    ...s,
                    adults: +f('adults'),
                    children: +f('children'),
                    infants: +f('infants'),
                    cabin: f('cabin') as Search['cabin'],
                  })
                }
                close()
              }}
            >
              {panel === 'dates' ? (
                <>
                  <Field
                    label="Ida"
                    name="depart"
                    type="date"
                    required
                    min={isoDay()}
                    defaultValue={s.depart}
                  />
                  {s.back && (
                    <Field
                      label="Volta"
                      name="back"
                      type="date"
                      required
                      min={isoDay()}
                      defaultValue={s.back}
                    />
                  )}
                  <Select
                    label="Flexibilidade"
                    name="flex"
                    options={{ 0: 'Datas exatas', 1: '± 1 dia', 3: '± 3 dias', 7: '± 7 dias' }}
                    defaultValue={s.flex}
                  />
                </>
              ) : (
                <>
                  {(['adults', 'children', 'infants'] as const).map((k, i) => (
                    <Field
                      label={['Adultos', 'Crianças', 'Bebês no colo'][i]}
                      key={k}
                      name={k}
                      type="number"
                      min={i ? 0 : 1}
                      required
                      max={9}
                      defaultValue={s[k]}
                    />
                  ))}
                  <Select label="Cabine" name="cabin" options={cabins} defaultValue={s.cabin} />
                </>
              )}
              <button className="btn">Aplicar</button>
            </form>
          )}
        </Modal>
      )}
    </div>
  )
}
