import { useState, type FormEvent } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BellPlus,
  CalendarDays,
  Check,
  ChevronRight,
  Luggage,
  MapPin,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  ThumbsUp,
  UsersRound,
} from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { useApp } from '../app/store'
import { Empty, Field, Modal, Select, entries, integer } from '../app/ui'
import { airportsValid, cities, city } from '../domain/airports'
import { onRoute, strategies, type Strategy } from '../domain/engine'
import {
  cabins,
  cents,
  dateRange,
  isoDay,
  money,
  num,
  timestamp,
  type PickData,
  type Row,
  type Search as FlightSearch,
  type Trip,
} from '../domain/model'
import { encodeSearch } from './SearchBox'
import { BookedFlightDetails } from './BookedFlights'
import {
  normalizeFlightNumbers,
  separateBookings,
  validCapacity,
  type Capacity,
  type CapacityClaim,
} from './trip-capacity'

const tripStates = {
  planned: 'Planejada',
  booked: 'Reservada',
  done: 'Concluída',
  cancelled: 'Cancelada',
}

type TripGroup = Trip &
  Partial<Pick<FlightSearch, 'adults' | 'children' | 'infants'>> & { splitApproved?: boolean }
type Ranking = 'equivalent' | 'cash' | 'duration'
type StrategyRow = { quote: Row<'offer'>; plan: Strategy }

function searchForTrip(trip: TripGroup): FlightSearch {
  return {
    origins: [trip.origin],
    destinations: [trip.destination],
    depart: trip.from,
    back: trip.to || undefined,
    adults: trip.adults ?? trip.passengers,
    children: trip.children ?? 0,
    infants: trip.infants ?? 0,
    cabin: trip.cabin,
    flex: 0,
  }
}

function formattedDates(trip: Trip) {
  return dateRange({ depart: trip.from, back: trip.to || undefined })
}

function people(count: number) {
  return count === 1 ? '1 viajante' : `${num(count)} viajantes`
}

function duration(minutes?: number) {
  if (!minutes) return 'Duração a confirmar'
  const hours = Math.floor(minutes / 60)
  const remainder = minutes % 60
  return [hours > 0 ? `${hours}h` : '', remainder > 0 ? `${remainder}min` : ''].filter(Boolean).join(' ')
}

function TripForm({ row, close }: { row?: Row<'trip'>; close: () => void }) {
  const { session, profile, save, flash } = useApp()
  const [saving, setSaving] = useState(false)
  const trip: TripGroup | undefined = row?.data
  const roster = session.members.filter((member) => member.userId !== session.userId)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const field = entries(form)
    const name = field('name')
    const origin = field('origin').toUpperCase()
    const destination = field('destination').toUpperCase()
    const from = field('from')
    const to = field('to')
    const adults = integer(field('adults')) ?? 0
    const children = integer(field('children')) ?? 0
    const infants = integer(field('infants')) ?? 0
    const budget = cents(field('budget'))
    const bags = integer(field('bags'))
    if (!name || !airportsValid([origin, destination]) || origin === destination) {
      return flash('Informe o nome e dois códigos de aeroportos diferentes.')
    }
    if (!from || (to && to < from)) return flash('Confira as datas de ida e volta.')
    if (adults < 1 || adults + children > 9 || infants > adults) {
      return flash('Informe de 1 a 9 passageiros com assento e até um bebê de colo por adulto.')
    }
    if (field('budget') && budget == null)
      return flash('Informe o orçamento em reais, com até duas casas decimais.')
    if (bags == null) return flash('Informe a quantidade de malas.')
    const members = new FormData(form).getAll('members').map(String)
    const data: TripGroup = {
      name,
      origin,
      destination,
      from,
      to,
      adults,
      children,
      infants,
      passengers: adults + children + infants,
      cabin: field('cabin') as Trip['cabin'],
      bags,
      budget,
      status: field('status') as Trip['status'],
      notes: field('notes') || undefined,
      flight: trip?.flight,
      members,
      splitApproved: field('splitApproved') === 'on',
    }
    setSaving(true)
    const id = await save('trip', data, row?.id)
    setSaving(false)
    if (id) {
      close()
      flash(row ? 'Viagem atualizada.' : 'Viagem criada.')
    }
  }

  return (
    <Modal title={row ? 'Editar viagem' : 'Planejar viagem'} close={close}>
      <form className="form" onSubmit={submit}>
        <div className="full">
          <Field
            label="Nome da viagem"
            name="name"
            maxLength={120}
            placeholder="Férias em família"
            required
            defaultValue={trip?.name}
          />
        </div>
        <datalist id="trip-airports">
          {Object.entries(cities).map(([code, name]) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </datalist>
        <Field
          label="Origem (IATA)"
          name="origin"
          list="trip-airports"
          autoCapitalize="characters"
          maxLength={3}
          required
          defaultValue={trip?.origin ?? profile.airports[0]}
        />
        <Field
          label="Destino (IATA)"
          name="destination"
          list="trip-airports"
          autoCapitalize="characters"
          maxLength={3}
          required
          defaultValue={trip?.destination}
        />
        <Field
          label="Ida desejada"
          name="from"
          type="date"
          required
          min={trip ? undefined : isoDay()}
          defaultValue={trip?.from}
        />
        <Field
          label="Volta desejada (opcional)"
          name="to"
          type="date"
          min={trip ? undefined : isoDay()}
          defaultValue={trip?.to}
        />
        <div className="full trip-group">
          <Field
            label="Adultos"
            name="adults"
            type="number"
            step={1}
            min={1}
            max={9}
            required
            defaultValue={trip?.adults ?? trip?.passengers ?? 1}
          />
          <Field
            label="Crianças"
            name="children"
            type="number"
            step={1}
            min={0}
            max={8}
            required
            defaultValue={trip?.children ?? 0}
          />
          <Field
            label="Bebês no colo"
            name="infants"
            type="number"
            step={1}
            min={0}
            max={9}
            required
            defaultValue={trip?.infants ?? 0}
          />
        </div>
        <Select label="Cabine" name="cabin" options={cabins} defaultValue={trip?.cabin ?? 'economy'} />
        <Field
          label="Malas por pessoa (mín.)"
          name="bags"
          type="number"
          step={1}
          min={0}
          max={9}
          required
          defaultValue={trip?.bags ?? 0}
        />
        <Field
          label="Orçamento do grupo (R$)"
          name="budget"
          inputMode="decimal"
          placeholder="Opcional"
          defaultValue={trip?.budget == null ? '' : (trip.budget / 100).toFixed(2).replace('.', ',')}
        />
        <Select
          label="Situação"
          name="status"
          options={tripStates}
          defaultValue={trip?.status ?? 'planned'}
        />
        <label className="full">
          Preferências da viagem
          <textarea
            name="notes"
            rows={2}
            maxLength={1000}
            placeholder="Saídas depois das 8h"
            defaultValue={trip?.notes}
          />
        </label>
        {roster.length > 0 ? (
          <fieldset className="full trip-sharing">
            <legend>Compartilhar com</legend>
            <small>
              Os familiares escolhidos poderão consultar a viagem e adicionar notas e alternativas.
            </small>
            {roster.map((member) => (
              <label key={member.userId}>
                <input
                  type="checkbox"
                  name="members"
                  value={member.userId}
                  defaultChecked={trip?.members.includes(member.userId)}
                />
                {member.displayName}
              </label>
            ))}
          </fieldset>
        ) : (
          <small className="full hint">
            <ShieldCheck size={16} /> A viagem ficará privada.
          </small>
        )}
        {roster.length > 0 && (
          <label className="full">
            <input type="checkbox" name="splitApproved" defaultChecked={trip?.splitApproved === true} />
            Permitir comparação de duas reservas separadas para o grupo
          </label>
        )}
        <div className="full row">
          <button className="btn" disabled={saving}>
            {saving ? 'Salvando…' : 'Salvar viagem'}
          </button>
          <button type="button" className="btn outline" onClick={close}>
            Cancelar
          </button>
        </div>
      </form>
    </Modal>
  )
}

function TripLink({ row }: { row: Row<'trip'> }) {
  const { session } = useApp()
  const { data } = row
  const shared = row.owner_id !== session.userId || data.members.length > 0
  return (
    <Link className="trip-link" to={'/viagem/' + row.id}>
      <div className="trip-link-icon">
        <MapPin size={22} aria-hidden="true" />
      </div>
      <div className="trip-link-main">
        <h3>{data.name}</h3>
        <small>
          {data.origin} → {city(data.destination)} · {formattedDates(data)}
        </small>
      </div>
      <div className="trip-link-meta">
        <b>{tripStates[data.status]}</b>
        <small>
          {people(data.passengers)}
          {shared ? ' · Compartilhada' : ''}
        </small>
      </div>
      <ChevronRight size={19} aria-hidden="true" />
    </Link>
  )
}

export function Trips() {
  const { rows } = useApp()
  const [adding, setAdding] = useState(false)
  const all = [...rows('trip')].sort((a, b) => a.data.from.localeCompare(b.data.from))
  const planned = all.filter((r) => r.data.status === 'planned')
  const past = all.filter((r) => r.data.status !== 'planned')
  return (
    <section className="stack" aria-labelledby="trips-heading">
      <div className="between">
        <div className="family-heading">
          <h2 id="trips-heading">Viagens planejadas</h2>
          <p>Organize datas, compare passagens e acompanhe as escolhas da família.</p>
        </div>
        <button className="btn" onClick={() => setAdding(true)}>
          <Plus size={18} /> Planejar viagem
        </button>
      </div>
      {planned.length ? (
        <div className="trip-list">
          {planned.map((row) => (
            <TripLink key={row.id} row={row} />
          ))}
        </div>
      ) : (
        <Empty>
          <CalendarDays aria-hidden="true" /> Nenhuma viagem em planejamento.
        </Empty>
      )}
      {past.length > 0 && (
        <details className="panel">
          <summary>Reservadas e anteriores ({past.length})</summary>
          <div className="trip-list">
            {past.map((row) => (
              <TripLink key={row.id} row={row} />
            ))}
          </div>
        </details>
      )}
      {adding && <TripForm close={() => setAdding(false)} />}
    </section>
  )
}

function StrategyList({ trip, search }: { trip: Trip; search: FlightSearch }) {
  const { rows, profile, tracking } = useApp()
  const [ranking, setRanking] = useState<Ranking>('equivalent')
  const offers = rows('offer')
  const campaignProfiles = offers.map((offer) => ({
    offer: offer.data,
    registered: tracking(offer.id)?.registered,
  }))
  const wallet = rows('wallet').map((row) => row.data)
  const relevant = offers.filter(
    ({ data }) => onRoute(data, search) && (data.bags == null || data.bags >= trip.bags),
  )
  const alternatives: StrategyRow[] = relevant.flatMap((quote) => {
    try {
      return strategies(quote.data, search, wallet, campaignProfiles, profile).map((plan) => ({
        quote,
        plan,
      }))
    } catch {
      return [
        {
          quote,
          plan: {
            label: 'Valores a conferir',
            reasons: ['Revise os dados da cotação para compará-la.'],
          },
        },
      ]
    }
  })
  const rankValue = ({ quote, plan }: StrategyRow) =>
    (ranking === 'duration' ? quote.data.duration : ranking === 'cash' ? plan.cash : plan.equivalent) ??
    Number.POSITIVE_INFINITY
  const group = ({ plan }: StrategyRow) => (plan.blocked ? 2 : plan.reasons.length ? 1 : 0)
  alternatives.sort(
    (a, b) =>
      group(a) - group(b) ||
      rankValue(a) - rankValue(b) ||
      (a.quote.data.duration ?? Infinity) - (b.quote.data.duration ?? Infinity),
  )
  const ready = alternatives.filter((row) => group(row) === 0)
  const conditional = alternatives.filter((row) => group(row) !== 0)
  const renderPlan = ({ quote, plan }: StrategyRow) => (
    <li className="trip-plan" key={`${quote.id}:${plan.label}:${plan.details ?? ''}`}>
      <div>
        <Link className="more" to={'/oferta/' + quote.id + encodeSearch(search)}>
          {quote.data.title} <ArrowRight size={15} />
        </Link>
        <b>{plan.label}</b>
        <small>
          {quote.data.source} · {duration(quote.data.duration)} · {timestamp(quote.data.observedAt)}
        </small>
        {plan.details && <small>{plan.details}</small>}
        {plan.after && <small>Crédito previsto até {timestamp(plan.after)}</small>}
        {plan.remaining != null && quote.data.program && (
          <small>
            {num(plan.remaining)} pontos remanescentes em {quote.data.program}
          </small>
        )}
        {plan.reasons.length > 0 && <small className="warn">{plan.reasons.join(' · ')}</small>}
      </div>
      <div className="trip-plan-cost">
        {quote.data.points != null && (
          <small>
            {num(quote.data.points)} pontos {quote.data.program || ''}{' '}
            {quote.data.unit === 'per_person'
              ? 'por pessoa'
              : quote.data.unit !== 'total'
                ? 'informados'
                : ''}
          </small>
        )}
        <strong>{plan.cash != null ? money(plan.cash) : 'Total a confirmar'}</strong>
        <small>{group({ quote, plan }) ? 'Desembolso estimado' : 'Desembolso do grupo'}</small>
        {plan.equivalent != null && quote.data.points != null && (
          <small>{money(plan.equivalent)} de custo equivalente</small>
        )}
        {!plan.reasons.length && trip.budget != null && plan.cash != null && (
          <small className={plan.cash > trip.budget ? 'warn' : 'ok'}>
            {plan.cash > trip.budget ? 'Acima da meta de desembolso' : 'Dentro da meta de desembolso'}
          </small>
        )}
      </div>
    </li>
  )

  return (
    <section className="panel stack" aria-labelledby="strategy-heading">
      <div className="between">
        <div className="family-heading">
          <h2 id="strategy-heading">Opções para a viagem</h2>
          <p>A comparação usa as suas cotações e os seus pontos por programa.</p>
        </div>
        {alternatives.length > 0 && (
          <Select
            label="Ordenar opções"
            options={{
              equivalent: 'Custo equivalente',
              cash: 'Menor desembolso',
              duration: 'Menor duração',
            }}
            value={ranking}
            onChange={(e) => setRanking(e.target.value as Ranking)}
          />
        )}
      </div>
      {alternatives.length === 0 && (
        <Empty>Sem cotações registradas para a rota, datas e condições da viagem.</Empty>
      )}
      {ready.length > 0 && (
        <div>
          <h3>Condições atendidas</h3>
          <small>Preços e assentos observados podem mudar no site da fonte.</small>
          <ul className="family-ledger">{ready.map(renderPlan)}</ul>
        </div>
      )}
      {conditional.length > 0 && (
        <div>
          <h3>Exigem confirmação</h3>
          <ul className="family-ledger">{conditional.map(renderPlan)}</ul>
        </div>
      )}
    </section>
  )
}

function PickForm({ tripId, close }: { tripId: string; close: () => void }) {
  const { save, flash } = useApp()
  const [saving, setSaving] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const field = entries(event.currentTarget)
    const title = field('title')
    const price = cents(field('price'))
    if (!title || (field('price') && price == null)) return flash('Confira o título e o valor em reais.')
    const data: PickData = { title, price, details: field('details') || undefined }
    setSaving(true)
    const id = await save('pick', data, undefined, tripId)
    setSaving(false)
    if (id) {
      close()
      flash('Alternativa adicionada.')
    }
  }
  return (
    <Modal title="Anotar alternativa" close={close}>
      <form className="stack" onSubmit={submit}>
        <Field
          label="Título"
          name="title"
          required
          maxLength={240}
          placeholder="Voo direto no primeiro horário"
        />
        <Field
          label="Preço informado para o grupo (R$)"
          name="price"
          inputMode="decimal"
          placeholder="Opcional"
        />
        <label>
          Detalhes para quem acompanha a viagem
          <textarea name="details" rows={3} maxLength={2000} />
        </label>
        <div className="row">
          <button className="btn" disabled={saving}>
            {saving ? 'Salvando…' : 'Adicionar alternativa'}
          </button>
          <button type="button" className="btn outline" onClick={close}>
            Cancelar
          </button>
        </div>
      </form>
    </Modal>
  )
}

function voteFor(row: Row<'note'>) {
  return 'voteFor' in row.data && (typeof row.data.voteFor === 'string' || row.data.voteFor === null)
    ? row.data.voteFor
    : undefined
}

function TripShortlist({ tripId }: { tripId: string }) {
  const { rows, session, save, remove } = useApp()
  const [adding, setAdding] = useState(false)
  const [voting, setVoting] = useState(false)
  const [deleting, setDeleting] = useState<Row<'pick'>>()
  const [removing, setRemoving] = useState(false)
  const visibleOfferIds = new Set(rows('offer').map((row) => row.id))
  const picks = rows('pick').filter((row) => row.trip_id === tripId && !('capacity' in row.data))
  const votes = new Map<string, Row<'note'>>()
  for (const row of rows('note').filter(({ trip_id }) => trip_id === tripId)) {
    if (voteFor(row) === undefined) continue
    const previous = votes.get(row.owner_id)
    if (
      !previous ||
      previous.updated_at < row.updated_at ||
      (previous.updated_at === row.updated_at && previous.id < row.id)
    ) {
      votes.set(row.owner_id, row)
    }
  }
  const mine = votes.get(session.userId)

  async function vote(pickId: string) {
    const data = { text: 'Voto na viagem', voteFor: mine && voteFor(mine) === pickId ? null : pickId }
    setVoting(true)
    await save('note', data, mine?.id, tripId)
    setVoting(false)
  }

  return (
    <section className="stack" aria-labelledby="shortlist-heading">
      <div className="between">
        <h2 id="shortlist-heading">Alternativas salvas</h2>
        <button className="btn outline" onClick={() => setAdding(true)}>
          <Plus size={17} /> Anotar alternativa
        </button>
      </div>
      {!picks.length && (
        <Empty>
          Salve um resumo pelo detalhe de uma oferta ou anote uma alternativa para votar depois.
        </Empty>
      )}
      {picks.length > 0 && (
        <ul className="family-ledger">
          {picks.map((row) => {
            const option = row.data
            const myVote = !!mine && voteFor(mine) === row.id
            const count = [...votes.values()].filter((item) => voteFor(item) === row.id).length
            return (
              <li className="between" key={row.id}>
                <div className="stack family-tight">
                  <b>{option.title}</b>
                  {option.details && <p>{option.details}</p>}
                  {(option.points != null || option.price != null) && (
                    <small>
                      {[
                        option.price == null ? '' : money(option.price),
                        option.points == null
                          ? ''
                          : `${num(option.points)} pontos ${option.program || ''}`.trim(),
                      ]
                        .filter(Boolean)
                        .join(' + ')}{' '}
                      · Valores salvos
                    </small>
                  )}
                  {option.offerId && visibleOfferIds.has(option.offerId) && (
                    <Link className="more" to={'/oferta/' + option.offerId}>
                      Abrir cotação
                    </Link>
                  )}
                </div>
                <div className="row family-actions">
                  <button
                    className={`chip${myVote ? ' on' : ''}`}
                    aria-label={`Votar em ${option.title}`}
                    aria-pressed={myVote}
                    disabled={voting}
                    onClick={() => {
                      void vote(row.id)
                    }}
                  >
                    <ThumbsUp size={16} /> {count} {count === 1 ? 'voto' : 'votos'}
                  </button>
                  {row.owner_id === session.userId && (
                    <button className="more" onClick={() => setDeleting(row)}>
                      Remover
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {adding && <PickForm tripId={tripId} close={() => setAdding(false)} />}
      {deleting && (
        <Modal title="Remover alternativa?" close={() => setDeleting(undefined)}>
          <p>{deleting.data.title}</p>
          <div className="row">
            <button className="btn outline" onClick={() => setDeleting(undefined)}>
              Cancelar
            </button>
            <button
              className="btn family-danger"
              disabled={removing}
              onClick={async () => {
                setRemoving(true)
                await remove(deleting.id)
                setRemoving(false)
                setDeleting(undefined)
              }}
            >
              Remover alternativa
            </button>
          </div>
        </Modal>
      )}
    </section>
  )
}

function CapabilityForm({
  tripId,
  search,
  options,
  claim,
  close,
}: {
  tripId: string
  search: FlightSearch
  options: Row<'pick'>[]
  claim?: CapacityClaim
  close: () => void
}) {
  const { save, flash, session, rows } = useApp()
  const [saving, setSaving] = useState(false)
  const previous = claim?.capacity

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const field = entries(event.currentTarget)
    const optionId = field('optionId')
    const flights = normalizeFlightNumbers(field('flights'))
    const adults = integer(field('adults'))
    const children = integer(field('children'))
    const infants = integer(field('infants'))
    const program = field('program')
    const points = integer(field('points'))
    const cash = cents(field('cash'))
    if (!flights) return flash('Informe os números dos voos, separados por vírgula.')
    if (!options.some((row) => row.id === optionId) || field('confirmed') !== 'on') {
      return flash('Selecione a alternativa e confirme as condições da emissão.')
    }
    if (
      adults == null ||
      children == null ||
      infants == null ||
      adults < 1 ||
      adults > search.adults ||
      children > search.children ||
      infants > search.infants ||
      infants > adults
    ) {
      return flash('Confira a distribuição de passageiros da sua reserva.')
    }
    if (points == null || points <= 0 || cash == null || !program) {
      return flash('Informe o programa, os pontos e o desembolso total da reserva.')
    }
    const capacity: Capacity = {
      optionId,
      flights,
      adults,
      children,
      infants,
      program,
      points,
      cash,
      confirmed: true,
    }
    const data = { title: 'Capacidade de emissão', capacity }
    const existing = rows('pick')
      .filter((row) => row.trip_id === tripId && row.owner_id === session.userId)
      .find(
        (row) =>
          'capacity' in row.data &&
          validCapacity(row.data.capacity) &&
          row.data.capacity.optionId === optionId,
      )
    setSaving(true)
    const id = await save('pick', data, claim?.id ?? existing?.id, tripId)
    setSaving(false)
    if (id) {
      close()
      flash('Capacidade compartilhada com a viagem.')
    }
  }
  return (
    <Modal title={claim ? 'Editar minha capacidade' : 'Compartilhar minha capacidade'} close={close}>
      <form className="form" onSubmit={submit}>
        {claim ? (
          <div className="full family-tight stack">
            <b>{options.find((option) => option.id === previous?.optionId)?.data.title}</b>
            <input type="hidden" name="optionId" value={previous?.optionId} />
          </div>
        ) : (
          <div className="full">
            <Select
              label="Alternativa na viagem"
              name="optionId"
              required
              options={Object.fromEntries(options.map((row) => [row.id, row.data.title]))}
            />
          </div>
        )}
        <div className="full">
          <Field
            label="Números dos voos, na ordem dos trechos"
            name="flights"
            placeholder="LA 3290, LA 3291"
            required
            maxLength={80}
            defaultValue={previous?.flights}
          />
        </div>
        <div className="full trip-group">
          <Field
            label="Adultos"
            name="adults"
            type="number"
            min={1}
            max={search.adults}
            step={1}
            required
            defaultValue={previous?.adults ?? 1}
          />
          <Field
            label="Crianças"
            name="children"
            type="number"
            min={0}
            max={search.children}
            step={1}
            required
            defaultValue={previous?.children ?? 0}
          />
          <Field
            label="Bebês no colo"
            name="infants"
            type="number"
            min={0}
            max={search.infants}
            step={1}
            required
            defaultValue={previous?.infants ?? 0}
          />
        </div>
        <Field
          label="Meu programa de milhas"
          name="program"
          maxLength={120}
          required
          defaultValue={previous?.program}
        />
        <Field
          label="Pontos para esta reserva"
          name="points"
          type="number"
          min={1}
          max={999999999999}
          step={1}
          required
          defaultValue={previous?.points}
        />
        <Field
          label="Total em reais, incluindo taxas"
          name="cash"
          inputMode="decimal"
          required
          defaultValue={previous && (previous.cash / 100).toFixed(2).replace('.', ',')}
        />
        <label className="full">
          <input type="checkbox" name="confirmed" required />
          Confirmei os assentos, os custos, a cabine e a bagagem. Meu programa permite emitir para essas
          pessoas.
        </label>
        <small className="full">
          Quem acompanha a viagem verá os valores desta reserva. Seu saldo permanece privado.
        </small>
        <div className="full row">
          <button className="btn" disabled={saving}>
            {saving ? 'Compartilhando…' : 'Compartilhar capacidade'}
          </button>
          <button type="button" className="btn outline" onClick={close}>
            Cancelar
          </button>
        </div>
      </form>
    </Modal>
  )
}

function TripCapacity({ row, search }: { row: Row<'trip'>; search: FlightSearch }) {
  const { session, rows, remove } = useApp()
  const [edit, setEdit] = useState<CapacityClaim | 'new'>()
  const [removing, setRemoving] = useState<string>()
  const title = (owner: string) =>
    owner === session.userId
      ? 'Você'
      : (session.members.find((member) => member.userId === owner)?.displayName ?? 'Familiar')
  const picks = rows('pick').filter((item) => item.trip_id === row.id)
  const options = picks.filter((item) => !('capacity' in item.data))
  const optionTitles = new Map(options.map((item) => [item.id, item.data.title]))
  const activeMembers = new Set([session.userId, ...session.members.map((member) => member.userId)])
  const claims = picks.flatMap((item): CapacityClaim[] =>
    'capacity' in item.data && validCapacity(item.data.capacity) && activeMembers.has(item.owner_id)
      ? [{ id: item.id, owner: item.owner_id, updatedAt: item.updated_at, capacity: item.data.capacity }]
      : [],
  )
  const approved = (row.data as TripGroup).splitApproved === true && row.data.status === 'planned'
  const plans = separateBookings(claims, new Set(optionTitles.keys()), activeMembers, search, approved)
  if (!row.data.members.length && !claims.length) return null

  function renderCapacity({ owner, capacity }: CapacityClaim) {
    return (
      <span>
        <b>{title(owner)}</b> · {people(capacity.adults + capacity.children + capacity.infants)}
        {' · '}
        {num(capacity.points)} pontos {capacity.program} + {money(capacity.cash)}
      </span>
    )
  }
  return (
    <section className="panel stack" aria-labelledby="trip-capacity-heading">
      <div className="between">
        <div className="family-heading">
          <h2 id="trip-capacity-heading">Emissões compartilhadas</h2>
          <p>
            Informe o que você consegue emitir para esta viagem. O grupo vê apenas os pontos e o total da
            sua reserva.
          </p>
        </div>
        {options.length > 0 && row.data.status === 'planned' && (
          <button className="btn outline" onClick={() => setEdit('new')}>
            <Plus size={17} /> Compartilhar capacidade
          </button>
        )}
      </div>
      {options.length === 0 && (
        <small>Salve uma alternativa antes de declarar capacidade de emissão.</small>
      )}
      {claims.length > 0 && (
        <ul className="family-ledger">
          {claims.map((item) => (
            <li className="between" key={item.id}>
              <div className="trip-capacity">
                {renderCapacity(item)}
                <small>
                  {optionTitles.get(item.capacity.optionId) ?? 'Alternativa removida'} ·{' '}
                  {item.capacity.flights} · {timestamp(item.updatedAt)}
                </small>
              </div>
              {item.owner === session.userId && (
                <div className="row family-actions">
                  {optionTitles.has(item.capacity.optionId) && (
                    <button className="more" onClick={() => setEdit(item)}>
                      Editar capacidade
                    </button>
                  )}
                  <button
                    className="more"
                    disabled={removing === item.id}
                    onClick={async () => {
                      setRemoving(item.id)
                      await remove(item.id)
                      setRemoving(undefined)
                    }}
                  >
                    Retirar capacidade
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {row.data.status === 'planned' && !approved && (
        <small>
          O responsável pode autorizar a comparação de reservas separadas ao editar a viagem.
        </small>
      )}
      {approved && plans.length === 0 && (
        <small>Ainda não há duas declarações confirmadas que cubram todo o grupo nos mesmos voos.</small>
      )}
      {plans.length > 0 && (
        <section className="trip-capacity" aria-label="Combinações condicionais de reservas separadas">
          <h3>Duas reservas separadas</h3>
          <p>Reconfirme os assentos e as condições com os dois titulares antes de emitir.</p>
          <ul className="family-ledger">
            {plans.map(({ first, second, cash }) => (
              <li className="between" key={first.id + ':' + second.id}>
                <div className="trip-capacity">
                  <b>{optionTitles.get(first.capacity.optionId)}</b>
                  {renderCapacity(first)}
                  {renderCapacity(second)}
                </div>
                <div>
                  <strong>{money(cash)}</strong>
                  <small>Desembolso total das duas reservas</small>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {edit && (
        <CapabilityForm
          tripId={row.id}
          search={search}
          options={options}
          claim={edit === 'new' ? undefined : edit}
          close={() => setEdit(undefined)}
        />
      )}
    </section>
  )
}

function TripNotes({ tripId }: { tripId: string }) {
  const { rows, save, session, flash } = useApp()
  const [editing, setEditing] = useState<Row<'note'>>()
  const [saving, setSaving] = useState(false)
  const notes = rows('note')
    .filter((row) => row.trip_id === tripId && voteFor(row) === undefined)
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const text = entries(form)('text')
    if (!text) return flash('Escreva uma nota.')
    setSaving(true)
    const id = await save('note', { text }, editing?.id, tripId)
    setSaving(false)
    if (id) {
      form.reset()
      setEditing(undefined)
      flash(editing ? 'Nota atualizada.' : 'Nota adicionada.')
    }
  }

  return (
    <section className="stack" aria-labelledby="notes-heading">
      <h2 id="notes-heading">Notas da viagem</h2>
      <form className="stack family-tight" key={editing?.id ?? 'new'} onSubmit={submit}>
        <label>
          {editing ? 'Editar nota' : 'Nova nota'}
          <textarea
            name="text"
            rows={3}
            maxLength={4000}
            required
            defaultValue={editing?.data.text}
            placeholder="Registre uma condição ou decisão da viagem"
          />
        </label>
        <div className="row">
          <button className="btn" disabled={saving}>
            {saving ? 'Salvando…' : editing ? 'Salvar nota' : 'Adicionar nota'}
          </button>
          {editing && (
            <button type="button" className="btn outline" onClick={() => setEditing(undefined)}>
              Cancelar edição
            </button>
          )}
        </div>
      </form>
      {notes.length > 0 && (
        <ul className="family-ledger">
          {notes.map((row) => {
            const own = row.owner_id === session.userId
            const author = own
              ? 'Você'
              : (session.members.find((member) => member.userId === row.owner_id)?.displayName ??
                'Familiar')
            return (
              <li key={row.id} className="between">
                <div>
                  <small>
                    {author} · {timestamp(row.updated_at)}
                  </small>
                  <p className="trip-note">{row.data.text}</p>
                </div>
                {own && (
                  <button className="more" onClick={() => setEditing(row)}>
                    <Pencil size={16} /> Editar nota
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function TripPage({ row }: { row: Row<'trip'> }) {
  const { session, save, flash } = useApp()
  const [editing, setEditing] = useState(false)
  const [changing, setChanging] = useState(false)
  const trip = row.data
  const isOwner = row.owner_id === session.userId
  const search = searchForTrip(trip)
  const sharedNames = session.members
    .filter((member) => trip.members.includes(member.userId) && member.userId !== session.userId)
    .map((member) => member.displayName)

  async function toggleReserved() {
    const next = trip.status === 'planned' ? 'booked' : 'planned'
    setChanging(true)
    const id = await save('trip', { ...trip, status: next }, row.id)
    setChanging(false)
    if (id)
      flash(
        next === 'booked'
          ? 'Reserva registrada. Os alertas da viagem foram pausados.'
          : 'Planejamento reaberto.',
      )
  }

  return (
    <div className="wrap page stack family trip">
      <Link className="more" to="/familia">
        <ArrowLeft size={17} /> Minhas viagens
      </Link>
      <section className="trip-overview stack" aria-labelledby="trip-heading">
        <div className="between">
          <div className="family-heading">
            <small>{tripStates[trip.status]}</small>
            <h1 id="trip-heading">{trip.name}</h1>
            <p>
              {city(trip.origin)} ({trip.origin}) → {city(trip.destination)} ({trip.destination})
            </p>
          </div>
          {isOwner && (
            <button className="btn outline" onClick={() => setEditing(true)}>
              <Pencil size={17} /> Editar viagem
            </button>
          )}
        </div>
        <div className="row trip-traits">
          <span>
            <CalendarDays size={18} /> {formattedDates(trip)}
          </span>
          <span>
            <UsersRound size={18} /> {people(trip.passengers)} · {cabins[trip.cabin]}
          </span>
          <span>
            <Luggage size={18} /> {num(trip.bags)} {trip.bags === 1 ? 'mala' : 'malas'} por pessoa
          </span>
          {trip.budget != null && <span>Orçamento de {money(trip.budget)} para o grupo</span>}
        </div>
        {trip.status === 'booked' && <BookedFlightDetails trip={trip} />}
        {trip.notes && <p className="trip-note">{trip.notes}</p>}
        <small>
          {isOwner
            ? sharedNames.length
              ? `Compartilhada com ${sharedNames.join(', ')}`
              : 'Viagem privada'
            : 'Viagem compartilhada com você'}
        </small>
        <div className="row">
          {trip.status === 'planned' ? (
            <>
              <Link className="btn" to={'/buscar' + encodeSearch(search)}>
                <Search size={18} /> Buscar passagens
              </Link>
              <Link className="btn outline" to={'/familia/alertas?tripId=' + encodeURIComponent(row.id)}>
                <BellPlus size={18} /> Criar alerta
              </Link>
            </>
          ) : (
            <small>Alertas pausados para esta viagem.</small>
          )}
          {isOwner && ['planned', 'booked'].includes(trip.status) && (
            <button className="btn outline" disabled={changing} onClick={toggleReserved}>
              <Check size={18} />{' '}
              {trip.status === 'planned' ? 'Marcar como reservada' : 'Reabrir planejamento'}
            </button>
          )}
        </div>
      </section>
      <StrategyList trip={trip} search={search} />
      <div className="trip-collaboration">
        <TripShortlist tripId={row.id} />
        <TripNotes tripId={row.id} />
      </div>
      <TripCapacity row={row} search={search} />
      {editing && <TripForm row={row} close={() => setEditing(false)} />}
    </div>
  )
}

export function TripDetail() {
  const { id } = useParams()
  const { rows } = useApp()
  const trip = rows('trip').find((row) => row.id === id)
  if (!trip)
    return (
      <div className="wrap page">
        <Empty>
          Esta viagem está indisponível.{' '}
          <Link className="more" to="/familia">
            Ver minhas viagens
          </Link>
        </Empty>
      </div>
    )
  return <TripPage key={trip.id} row={trip} />
}
