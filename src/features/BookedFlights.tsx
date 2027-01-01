import { useRef, useState, type FormEvent } from 'react'
import { ArrowRight, CalendarDays, Pencil, PlaneTakeoff, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useApp } from '../app/store'
import { External, Field, Modal, Select, entries } from '../app/ui'
import { airportsValid, cities, city } from '../domain/airports'
import { isoDay, shortDate, type Row, type Trip } from '../domain/model'
import { calendarFlights, maxCalendarBytes } from './booked-flight-calendar'
import './booked-flights.css'

const airlines = {
  azul: { name: 'Azul', url: 'https://www.voeazul.com.br/br/pt/home/reservas' },
  gol: { name: 'GOL', url: 'https://b2c.voegol.com.br/minhas-viagens/encontrar-viagem' },
  latam: { name: 'LATAM', url: 'https://www.latamairlines.com/br/pt/minhas-viagens' },
}
type AirlineKey = keyof typeof airlines

function flightAirline(value: string | undefined) {
  return value && Object.hasOwn(airlines, value) ? airlines[value as AirlineKey] : undefined
}

function flightName(destination: string, airline: string) {
  return `${city(destination)} · ${flightAirline(airline)?.name ?? airline}`
}

export function BookedFlightDetails({ trip }: { trip: Trip }) {
  const carrier = flightAirline(trip.flight?.airline)
  return (
    <>
      {trip.flight && (
        <p>
          {[carrier?.name ?? trip.flight.airline, trip.flight.number].filter(Boolean).join(' · ')}
          {trip.flight.departureTime && (
            <small>Saída às {trip.flight.departureTime} · Horário local</small>
          )}
        </p>
      )}
      {carrier && (
        <div>
          <External url={carrier.url}>Gerenciar na {carrier.name}</External>
        </div>
      )}
    </>
  )
}

function FlightForm({ row, close }: { row?: Row<'trip'>; close: () => void }) {
  const { profile, save, flash } = useApp()
  const [saving, setSaving] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const nextFile = useRef(0)
  const [calendar, setCalendar] = useState<ReturnType<typeof calendarFlights>>([])
  const [calendarMessage, setCalendarMessage] = useState('')
  const trip = row?.data
  const [airline, setAirline] = useState(() => {
    const saved = trip?.flight?.airline
    if (!saved) return ''
    return flightAirline(saved) ? saved : 'other'
  })

  async function loadCalendar(file?: File) {
    const loadId = ++nextFile.current
    setCalendar([])
    setCalendarMessage('')
    if (!file) return
    if (!file.name.toLowerCase().endsWith('.ics') || file.size > maxCalendarBytes) {
      setCalendarMessage('Escolha um arquivo .ics de até 256 KB.')
      return
    }
    try {
      const parsed = calendarFlights(await file.text())
      if (loadId !== nextFile.current) return
      setCalendar(parsed)
      setCalendarMessage(
        parsed.length
          ? ''
          : 'Nenhum trecho reconhecido neste arquivo. Confira o formato ou preencha os campos.',
      )
    } catch {
      if (loadId === nextFile.current) setCalendarMessage('Não foi possível ler o calendário.')
    }
  }

  function useCalendarFlight(flight: (typeof calendar)[number]) {
    setAirline(flight.airline ?? '')
    for (const [name, value] of Object.entries({
      origin: flight.origin,
      destination: flight.destination,
      from: flight.date,
      number: flight.number,
      departureTime: flight.departureTime,
    })) {
      const input = form.current?.elements.namedItem(name)
      if (input instanceof HTMLInputElement) input.value = value ?? ''
    }
    setCalendarMessage('Confira os campos e o horário local antes de salvar.')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const field = entries(event.currentTarget)
    const origin = field('origin').toUpperCase()
    const destination = field('destination').toUpperCase()
    const from = field('from')
    const number = field('number').toUpperCase().replace(/\s+/g, '')
    const carrier = airline === 'other' ? field('otherAirline') : airline
    const departureTime = field('departureTime')
    const passengers = trip?.passengers ?? Number(field('passengers'))
    if (!carrier || !airportsValid([origin, destination]) || origin === destination) {
      return flash('Informe a companhia e dois códigos de aeroporto diferentes.')
    }
    if (!from || (trip?.to && trip.to < from)) return flash('Confira as datas da viagem.')
    if (number && !/^[A-Z0-9]{2,3}\d{1,4}[A-Z]?$/.test(number)) {
      return flash('Confira o número do voo. Exemplo AD 1234.')
    }
    if (!trip && (!Number.isSafeInteger(passengers) || passengers < 1 || passengers > 9)) {
      return flash('Informe de 1 a 9 viajantes.')
    }
    const flight = {
      airline: carrier,
      number: number || undefined,
      departureTime: departureTime || undefined,
    }
    const name =
      trip && trip.name !== flightName(trip.destination, trip.flight?.airline ?? '')
        ? trip.name
        : flightName(destination, carrier)
    const data: Trip = trip
      ? { ...trip, name, origin, destination, from, flight }
      : {
          name,
          origin,
          destination,
          from,
          to: '',
          members: [],
          status: 'booked',
          passengers,
          cabin: 'economy',
          bags: 0,
          flight,
        }
    setSaving(true)
    const id = await save('trip', data, row?.id)
    setSaving(false)
    if (!id) return
    close()
    flash(row ? 'Voo atualizado.' : 'Voo registrado em Meus voos.')
  }

  return (
    <Modal title={row ? 'Editar voo reservado' : 'Registrar voo reservado'} close={close}>
      <form ref={form} className="form" onSubmit={submit}>
        {!trip && (
          <details className="full panel">
            <summary>Preencher a partir de um calendário</summary>
            <div className="stack">
              <Field
                label="Arquivo de calendário (.ics)"
                type="file"
                accept=".ics,text/calendar"
                onChange={(event) => void loadCalendar(event.target.files?.[0])}
              />
              {calendar.length > 0 && (
                <Select
                  label="Trecho do calendário"
                  defaultValue="choose"
                  options={{
                    choose: 'Selecione o trecho',
                    ...Object.fromEntries(
                      calendar.map((flight, index) => [
                        `flight-${index}`,
                        [
                          flight.number,
                          flight.origin &&
                            flight.destination &&
                            `${flight.origin} → ${flight.destination}`,
                          flight.date && shortDate(flight.date),
                        ]
                          .filter(Boolean)
                          .join(' · '),
                      ]),
                    ),
                  }}
                  onChange={(event) => {
                    const selected = event.target.value
                    const flight = selected.startsWith('flight-')
                      ? calendar[Number(selected.slice(7))]
                      : undefined
                    if (flight) useCalendarFlight(flight)
                  }}
                />
              )}
              {calendarMessage && <p role="status">{calendarMessage}</p>}
            </div>
          </details>
        )}
        <div className="full">
          <Select
            label="Companhia aérea"
            required
            value={airline}
            onChange={(event) => setAirline(event.target.value)}
            options={{
              '': 'Selecione',
              azul: 'Azul',
              gol: 'GOL',
              latam: 'LATAM',
              other: 'Outra companhia',
            }}
          />
        </div>
        {airline === 'other' && (
          <Field
            label="Nome da companhia"
            name="otherAirline"
            maxLength={70}
            required
            defaultValue={!flightAirline(trip?.flight?.airline) ? trip?.flight?.airline : undefined}
          />
        )}
        <datalist id="booked-flight-airports">
          {Object.entries(cities).map(([code, name]) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </datalist>
        <Field
          label="Origem (IATA)"
          name="origin"
          list="booked-flight-airports"
          autoCapitalize="characters"
          maxLength={3}
          required
          defaultValue={trip?.origin ?? profile.airports[0]}
        />
        <Field
          label="Destino (IATA)"
          name="destination"
          list="booked-flight-airports"
          autoCapitalize="characters"
          maxLength={3}
          required
          defaultValue={trip?.destination}
        />
        <Field label="Data do voo" name="from" type="date" required defaultValue={trip?.from} />
        <Field
          label="Hora local de saída (opcional)"
          name="departureTime"
          type="time"
          defaultValue={trip?.flight?.departureTime}
        />
        <Field
          label="Número do voo (opcional)"
          name="number"
          placeholder="AD 1234"
          autoCapitalize="characters"
          maxLength={9}
          defaultValue={trip?.flight?.number}
        />
        {!trip && (
          <Field
            label="Viajantes"
            name="passengers"
            type="number"
            min={1}
            max={9}
            defaultValue={1}
            required
          />
        )}
        <div className="full row">
          <button className="btn" disabled={saving}>
            {saving ? 'Salvando…' : 'Salvar voo'}
          </button>
          <button className="btn outline" type="button" onClick={close}>
            Cancelar
          </button>
        </div>
      </form>
    </Modal>
  )
}

function FlightCard({ row, edit }: { row: Row<'trip'>; edit?: () => void }) {
  const trip = row.data
  const carrier = flightAirline(trip.flight?.airline)
  const carrierName = carrier?.name ?? trip.flight?.airline
  return (
    <article className="panel booked-flight stack">
      <div className="between">
        <h3>{trip.name}</h3>
        {edit && (
          <button
            type="button"
            className="icon"
            aria-label={`Editar voo de ${trip.origin} para ${trip.destination}`}
            onClick={edit}
          >
            <Pencil size={18} />
          </button>
        )}
      </div>
      <div className="booked-flight-route">
        <span>
          <b>{trip.origin}</b>
          <small>{city(trip.origin)}</small>
        </span>
        <PlaneTakeoff size={20} aria-hidden="true" />
        <span>
          <b>{trip.destination}</b>
          <small>{city(trip.destination)}</small>
        </span>
      </div>
      <div className="row booked-flight-meta">
        <CalendarDays size={17} aria-hidden="true" />
        <span>
          {shortDate(trip.from)}
          {trip.to && ` – ${shortDate(trip.to)}`}
          {trip.flight?.departureTime && ` · ${trip.flight.departureTime}`}
        </span>
        {trip.flight?.number && <b>{trip.flight.number}</b>}
      </div>
      <div className="row booked-flight-actions">
        <Link className="more" to={'/viagem/' + row.id}>
          Detalhes da viagem <ArrowRight size={16} />
        </Link>
        {carrier && <External url={carrier.url}>Gerenciar na {carrierName}</External>}
      </div>
    </article>
  )
}

export function BookedFlights({ full = false }: { full?: boolean }) {
  const { rows, session } = useApp()
  const [editing, setEditing] = useState<Row<'trip'> | 'new' | null>(null)
  const today = isoDay()
  const booked = rows('trip')
    .filter(({ data }) => data.status === 'booked')
    .sort((left, right) =>
      `${left.data.from}${left.data.flight?.departureTime ?? ''}`.localeCompare(
        `${right.data.from}${right.data.flight?.departureTime ?? ''}`,
      ),
    )
  const upcoming = booked.filter(({ data }) => (data.to || data.from) >= today)
  const past = full ? booked.filter(({ data }) => (data.to || data.from) < today).reverse() : []
  const visible = full ? upcoming : upcoming.slice(0, 2)
  const Heading = full ? 'h1' : 'h2'
  const card = (row: Row<'trip'>) => (
    <FlightCard
      key={row.id}
      row={row}
      edit={row.owner_id === session.userId ? () => setEditing(row) : undefined}
    />
  )
  return (
    <section className="booked-flights stack" aria-labelledby="booked-flights-heading">
      <div className="booked-flights-heading">
        <Heading id="booked-flights-heading">Meus voos</Heading>
        <button className="btn outline" type="button" onClick={() => setEditing('new')}>
          <Plus size={17} aria-hidden="true" /> Registrar voo
        </button>
      </div>
      {visible.length ? (
        <div className="booked-flights-grid">{visible.map(card)}</div>
      ) : (
        <div className="panel booked-flights-empty">
          <PlaneTakeoff size={23} aria-hidden="true" />
          <div>
            <b>Nenhum voo reservado por aqui</b>
            <p>Já tem uma passagem? Registre o voo para vê-lo na tela inicial.</p>
          </div>
          {full && (
            <Link className="more" to="/buscar">
              Buscar passagens <ArrowRight size={16} />
            </Link>
          )}
        </div>
      )}
      {full && past.length > 0 && (
        <details className="panel">
          <summary>Voos anteriores ({past.length})</summary>
          <div className="booked-flights-grid">{past.map(card)}</div>
        </details>
      )}
      {!full && (
        <Link className="more" to="/voos">
          Ver meus voos <ArrowRight size={16} />
        </Link>
      )}
      {editing && (
        <FlightForm row={editing === 'new' ? undefined : editing} close={() => setEditing(null)} />
      )}
    </section>
  )
}
