import { simulate, perThousand, totalBrl } from '../domain/engine'
import { cents, isoDay, type Profile } from '../domain/model'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowLeftRight,
  ArrowRight,
  SlidersHorizontal,
  Plane,
  TicketPercent,
  UsersRound,
  Search,
} from 'lucide-react'
import {
  active,
  categories,
  kinds,
  dateRange,
  norm,
  shortDate,
  money,
  num,
  timestamp,
  type Offer,
  type Row,
} from '../domain/model'
import { city, photo } from '../domain/airports'
import { Empty, External, Field, Modal, Save, Section, Select, entries } from '../app/ui'
import { useApp } from '../app/store'
import { awardSearchSources, pointsCampaignSources } from '../lib/flights'
import { BookedFlights } from './BookedFlights'
import { SearchBox } from './SearchBox'

function metrics(o: Offer, profile: Profile, registered = false) {
  const result = simulate(o, profile, o.points ?? o.min ?? 1, registered)
  const qualified = !result.reasons.length
  return {
    bonus: qualified ? result.bps : undefined,
    cost: qualified && o.category === 'purchase' ? perThousand(totalBrl(o), result.total) : undefined,
  }
}
function CampaignBenefit({
  o,
  profile,
  registered,
}: {
  o: Offer
  profile: Profile
  registered?: boolean
}) {
  const { bonus, cost } = metrics(o, profile, registered)
  const maximum = Math.max(o.bonusBps ?? -1, ...(o.tiers ?? []).map((t) => t.bonusBps))
  if (o.category === 'redemption' || (o.kind === 'editorial' && maximum < 0)) {
    return o.points || (o.price != null && o.category === 'purchase') ? (
      <strong>
        <Price o={o} />
      </strong>
    ) : null
  }
  return (
    <>
      <strong>{maximum >= 0 ? 'Até ' + maximum / 100 + '% de bônus' : 'Consultar condições'}</strong>
      <span>
        {cost != null
          ? money(cost) + ' por mil pontos'
          : bonus != null
            ? bonus / 100 + '% na sua faixa, sujeito ao teto'
            : o.requiresRegistration && !registered
              ? 'Cadastro obrigatório'
              : 'Elegibilidade a confirmar'}
      </span>
    </>
  )
}
export function Price({ o }: { o: Offer }) {
  return (
    <>
      {o.unit === 'from' ? 'A partir de ' : ''}
      {o.points
        ? num(o.points) + (o.category === 'redemption' ? ' milhas' : ' pts') + (o.price ? ' + ' : '')
        : ''}
      {o.price != null && (!o.points || o.price > 0) ? money(o.price, o.currency) : ''}
      {!!o.extras && o.price != null && ' + ' + money(o.extras, o.currency)}
      {!o.points && o.price == null ? 'Preço a confirmar' : ''}
      {o.feesIncluded === false && o.fees == null && ' + taxas'}
      {o.feesIncluded === false && o.fees != null ? ' + ' + money(o.fees, o.currency) : ''}
    </>
  )
}
export function unit(o: Offer) {
  const n =
    o.adults != null && o.children != null && o.infants != null
      ? o.adults + o.children + o.infants
      : null
  if (
    o.unit === 'total' &&
    (o.extras == null ||
      o.feesIncluded == null ||
      (!o.feesIncluded && o.fees == null) ||
      o.price == null)
  )
    return 'Parcial' + (n ? ' para ' + n + (n === 1 ? ' pessoa' : ' pessoas') : '') + ' · a confirmar'
  return o.unit === 'total'
    ? n
      ? 'Total para ' + n + (n > 1 ? ' pessoas' : ' pessoa')
      : 'Total informado'
    : o.unit === 'per_person'
      ? 'Por pessoa'
      : o.unit === 'from'
        ? 'Indicativo'
        : 'Unidade a confirmar'
}
export const deadline = (o: Offer) =>
  o.expiresAt
    ? Date.parse(o.expiresAt) <= Date.now()
      ? 'Encerrada'
      : 'Até ' + shortDate(o.expiresAt)
    : 'Prazo não informado'
function ArticleLink({ o }: { o: Offer }) {
  if (o.kind !== 'editorial' || !o.url) return null
  return (
    <div className="article-link">
      <External url={o.url}>Abrir publicação</External>
    </div>
  )
}
export function Card({ r, compact = false }: { r: Row<'offer'>; compact?: boolean }) {
  const o = r.data,
    img = photo(o.destination)
  return (
    <article className="card">
      <Save id={r.id} />
      <Link to={'/oferta/' + r.id}>
        <div className="photo">
          {img ? <img src={'/' + img + '.webp'} loading="lazy" alt="" /> : <TicketPercent size={40} />}
          <span className="label">{o.kind === 'editorial' || o.review ? 'Anúncio' : kinds[o.kind]}</span>
        </div>
        <div className="body stack">
          <div className="between">
            <h3>{o.title}</h3>
            <ArrowRight size={18} />
          </div>
          <div className="hint">
            {o.origin && (
              <>
                {o.origin}
                {o.back ? <ArrowLeftRight size={14} /> : <ArrowRight size={14} />}
                {o.destination || 'Aberto'} ·{' '}
              </>
            )}
            {o.depart
              ? dateRange(o)
              : o.program || (o.kind === 'editorial' ? timestamp(o.observedAt) : o.source)}
          </div>
          <div className="between foot">
            <div>
              <strong>
                <Price o={o} />
              </strong>
              <small>{unit(o)}</small>
            </div>
            <span>{o.source}</span>
          </div>
          {!compact && (
            <small>
              {deadline(o)} · Visto em {timestamp(o.observedAt)}
            </small>
          )}
        </div>
      </Link>
      <ArticleLink o={o} />
    </article>
  )
}
const recentEditorial = (offer: Offer, now: number) =>
  offer.freshness !== 'stale' &&
  offer.kind === 'editorial' &&
  Date.parse(offer.observedAt) > now - 7 * 86_400_000 &&
  Date.parse(offer.observedAt) <= now &&
  (!offer.startsAt || Date.parse(offer.startsAt) <= now) &&
  (!offer.expiresAt || Date.parse(offer.expiresAt) > now)

export function Home() {
  const { rows, profile } = useApp()
  const all = rows('offer').filter((r) => active(r.data) && r.data.freshness !== 'stale')
  const now = Date.now()
  const articles = rows('offer')
    .filter(
      ({ data: o }) =>
        recentEditorial(o, now) &&
        !!o.url &&
        (o.category === 'flight' || o.category === 'redemption') &&
        (o.points || o.price),
    )
    .sort(
      (a, b) =>
        Number(profile.airports.includes(b.data.origin ?? '')) -
          Number(profile.airports.includes(a.data.origin ?? '')) ||
        Date.parse(b.data.observedAt) - Date.parse(a.data.observedAt),
    )
    .slice(0, 3)
  const upcoming = rows('trip').some(
    ({ data }) => data.status === 'booked' && (data.to || data.from) >= isoDay(),
  )
  const trips = rows('trip').filter((r) => r.data.status === 'planned')
  const picks = all
    .filter(
      (r) =>
        r.data.category === 'flight' &&
        (!r.data.depart || r.data.depart >= isoDay()) &&
        r.data.expiresAt &&
        (!profile.airports.length || profile.airports.includes(r.data.origin ?? '')),
    )
    .sort(
      (a, b) =>
        Number(!!b.data.destination && trips.some((t) => t.data.destination === b.data.destination)) -
        Number(!!a.data.destination && trips.some((t) => t.data.destination === a.data.destination)),
    )
  const unique = picks
    .filter((r, i) => picks.findIndex((t) => t.data.destination === r.data.destination) === i)
    .slice(0, 3)
  const highlights = unique.length ? unique : articles
  return (
    <>
      {upcoming && (
        <div className="wrap">
          <BookedFlights />
        </div>
      )}
      <div className="hero">
        <div className="wrap">
          <h1>
            Para onde vamos<span>?</span>
          </h1>
          <p>Encontre passagens em reais ou milhas para a próxima viagem.</p>
          <SearchBox />
        </div>
      </div>
      <div className="wrap home">
        {!upcoming && <BookedFlights />}
        <Section
          title={unique.length ? 'Oportunidades para você' : 'Passagens anunciadas'}
          link="/promocoes"
        />
        {highlights.length ? (
          <div className="cards">
            {highlights.map((r) => (
              <Card r={r} key={r.id} compact />
            ))}
          </div>
        ) : (
          <Empty>
            Ainda não há anúncios recentes de passagens.{' '}
            <Link className="more" to="/buscar">
              Buscar passagens
            </Link>
          </Empty>
        )}
        <div className="columns">
          <section>
            <Section title="Suas viagens" link="/familia" />
            {trips.length ? (
              trips.slice(0, 3).map((t) => (
                <Link className="line" to={'/viagem/' + t.id} key={t.id}>
                  <Plane />
                  <span>
                    <b>{t.data.name}</b>
                    <small>
                      {t.data.origin} → {t.data.destination} ·{' '}
                      {dateRange({ depart: t.data.from, back: t.data.to })}
                    </small>
                  </span>
                  <ArrowRight />
                </Link>
              ))
            ) : (
              <Link className="more" to="/familia">
                Planejar uma viagem
              </Link>
            )}
          </section>
          <section>
            <Section title="Prazos importantes" link="/milhas" text="Ver milhas" />
            {!all.some((r) => r.data.category !== 'flight' && r.data.expiresAt) &&
              !rows('wallet').some(
                (w) => w.data.expires && w.data.expires >= isoDay() && w.data.points > 0,
              ) && (
                <p>
                  Sem prazos próximos.{' '}
                  <Link className="more" to="/familia/carteira">
                    Adicionar vencimento
                  </Link>
                </p>
              )}
            {all
              .filter((r) => r.data.category !== 'flight' && r.data.expiresAt)
              .sort((a, b) => a.data.expiresAt!.localeCompare(b.data.expiresAt!))
              .slice(0, 2)
              .map((r) => (
                <Link className="line" key={r.id} to={'/oferta/' + r.id}>
                  <TicketPercent />
                  <span>
                    {r.data.title}
                    <small>{deadline(r.data)}</small>
                  </span>
                </Link>
              ))}
            {rows('wallet')
              .filter((r) => r.data.expires && r.data.expires >= isoDay() && r.data.points > 0)
              .sort((a, b) => a.data.expires!.localeCompare(b.data.expires!))
              .slice(0, 3)
              .map((r) => (
                <Link className="line" key={r.id} to="/familia/carteira">
                  <UsersRound />
                  {num(r.data.points)} pts · {r.data.program} · {shortDate(r.data.expires)}
                </Link>
              ))}
          </section>
        </div>
      </div>
    </>
  )
}
export function Board({ miles = false }: { miles?: boolean }) {
  const { rows, tracking, profile } = useApp()
  const [q, set] = useSearchParams(),
    [filters, show] = useState(false)
  const get = (k: string) => q.get(k) ?? ''
  const tab = get('tab') === 'Revisar' ? 'Anuncios' : get('tab') || 'Todas'
  const now = Date.now()
  function update(o: Record<string, string>) {
    const next = new URLSearchParams(q)
    for (const [k, v] of Object.entries(o))
      if (v) next.set(k, v)
      else next.delete(k)
    set(next, { replace: true, flushSync: true })
  }
  const matches = (a: string | undefined, k: string) => norm(a).includes(norm(get(k)))
  const list = rows('offer').filter(
    ({ data: o, id }) =>
      (!miles || o.category !== 'flight') &&
      (tab === 'Encerradas'
        ? !!o.expiresAt && Date.parse(o.expiresAt) <= now
        : tab === 'Anuncios'
          ? !!o.review && (!o.expiresAt || Date.parse(o.expiresAt) > now)
          : (active(o, now) || recentEditorial(o, now)) &&
            o.freshness !== 'stale' &&
            (!o.depart || o.kind !== 'quote' || o.depart >= isoDay())) &&
      (tab !== 'Salvas' || tracking(id)?.saved) &&
      (tab !== 'Para mim' ||
        profile.airports.includes(o.origin ?? '') ||
        profile.programs.includes(o.program ?? '')) &&
      (!get('type') || get('type') === o.category) &&
      matches(
        [
          o.title,
          o.destination,
          o.destination && city(o.destination),
          o.region,
          o.source,
          o.program,
          o.partner,
        ].join(' '),
        'q',
      ) &&
      (!get('bonus') ||
        (metrics(o, profile, tracking(id)?.registered).bonus ?? -1) >=
          (cents(get('bonus')) ?? Infinity)) &&
      (!get('cost') ||
        (metrics(o, profile, tracking(id)?.registered).cost ?? Infinity) <=
          (cents(get('cost')) ?? -1)) &&
      (!get('signup') || o.requiresRegistration === (get('signup') === 'yes')) &&
      (!get('trip') || (o.depart && !!o.back === (get('trip') === 'round'))) &&
      (!get('club') || o.tiers?.some((t) => matches(t.club, 'club'))) &&
      (!get('bank') || o.tiers?.some((t) => matches(t.bank, 'bank'))) &&
      matches(o.origin, 'origin') &&
      matches(o.program, 'program') &&
      matches(o.airline, 'airline') &&
      matches(o.seller ?? o.source, 'seller') &&
      (!get('kind') || o.kind === get('kind')) &&
      (!get('from') || (o.depart && o.depart >= get('from'))) &&
      (!get('to') || (o.depart && (o.back || o.depart) <= get('to'))) &&
      (!get('max') || (o.currency === 'BRL' && (o.price ?? Infinity) <= (cents(get('max')) ?? -1))) &&
      (!get('points') || (o.points ?? Infinity) <= +get('points')) &&
      (!get('until') || (o.expiresAt && o.expiresAt.slice(0, 10) <= get('until'))),
  )
  return (
    <div className="wrap page stack">
      <div className="between">
        <h1>{miles ? 'Pontos e milhas' : 'Promoções'}</h1>
        <Link className="btn outline" to="/buscar">
          Buscar passagens
        </Link>
      </div>
      <div className="tabs">
        {['Todas', 'Para mim', 'Salvas', 'Encerradas', 'Anuncios'].map((t) => (
          <button
            aria-pressed={t === tab}
            className={t === tab ? 'active' : ''}
            key={t}
            onClick={() => update({ tab: t })}
          >
            {t === 'Anuncios' ? 'Anúncios' : t}
          </button>
        ))}
      </div>
      {tab === 'Anuncios' && (
        <p className="hint">
          A fonte não informou todas as condições. Você não precisa aprovar nada. Abra a publicação para
          ver as regras e confira a disponibilidade no programa antes de emitir.
        </p>
      )}
      <div className="bar">
        <label className="search">
          <Search />
          <input
            aria-label="Pesquisar promoções"
            placeholder="Destino, programa ou parceiro"
            value={get('q')}
            onChange={(e) => update({ q: e.target.value })}
          />
        </label>
        <select
          aria-label="Categoria"
          value={get('type')}
          onChange={(e) => update({ type: e.target.value })}
        >
          <option value="">Categorias</option>
          {Object.entries(categories)
            .filter(([k]) => !miles || k !== 'flight')
            .map(([k, v]) => (
              <option value={k} key={k}>
                {v}
              </option>
            ))}
        </select>
        <button className="btn outline" onClick={() => show(true)}>
          <SlidersHorizontal size={17} />
          Filtros
        </button>
      </div>
      <div className="between">
        <p>
          {list.length} {list.length === 1 ? 'publicação' : 'publicações'}
        </p>
        {q.size > 0 && (
          <button className="more" onClick={() => set({})}>
            Limpar filtros
          </button>
        )}
      </div>
      {!list.length ? (
        <Empty>
          {q.size
            ? 'Nenhuma publicação corresponde a esta seleção.'
            : 'As fontes automáticas ainda não trouxeram publicações recentes para este mural.'}
        </Empty>
      ) : (
        <div className="cards">
          {list.map((r) =>
            r.data.category === 'flight' ? (
              <Card key={r.id} r={r} />
            ) : (
              <article className="card campaign" key={r.id}>
                <Save id={r.id} />
                <Link className="body stack" to={'/oferta/' + r.id}>
                  <TicketPercent />
                  <small>
                    {categories[r.data.category]} · {r.data.source}
                  </small>
                  <h3>{r.data.title}</h3>
                  {r.data.origin && r.data.destination && (
                    <b>
                      {r.data.origin} → {r.data.destination}
                    </b>
                  )}
                  <CampaignBenefit
                    o={r.data}
                    profile={profile}
                    registered={tracking(r.id)?.registered}
                  />
                  <small>
                    {deadline(r.data)} · {r.data.kind === 'editorial' ? 'Publicado' : 'Visto'} em{' '}
                    {timestamp(r.data.observedAt)}
                  </small>
                </Link>
                <ArticleLink o={r.data} />
              </article>
            ),
          )}
        </div>
      )}
      {miles && (
        <details className="panel">
          <summary>Consultar nos programas de pontos e milhas</summary>
          <p className="hint">
            Veja campanhas na Livelo e na Esfera ou consulte assentos em milhas nos programas aéreos.
          </p>
          <div className="row">
            {[...pointsCampaignSources, ...awardSearchSources].map((source) => (
              <External key={source.name} url={source.url}>
                {source.name}
              </External>
            ))}
          </div>
        </details>
      )}
      {filters && (
        <Modal title="Filtrar ofertas" close={() => show(false)}>
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault()
              const f = entries(e.currentTarget)
              update(Object.fromEntries([...new FormData(e.currentTarget).keys()].map((k) => [k, f(k)])))
              show(false)
            }}
          >
            {Object.entries({
              bonus: 'Bônus aplicável mínimo (%)',
              cost: 'Compra por mil até (R$)',
              club: 'Clube da faixa',
              bank: 'Banco da faixa',
              origin: 'Origem (IATA)',
              airline: 'Companhia',
              program: 'Programa',
              seller: 'Vendedor',
              from: 'Viagem a partir de',
              to: 'Viagem até',
              max: 'Preço anunciado até (R$)',
              points: 'Máximo de pontos',
              until: 'Vencimento até',
            }).map(([k, v]) => (
              <Field
                key={k}
                step={['max', 'bonus', 'cost'].includes(k) ? '0.01' : undefined}
                name={k}
                label={v}
                type={
                  ['from', 'to', 'until'].includes(k)
                    ? 'date'
                    : ['points', 'max', 'cost', 'bonus'].includes(k)
                      ? 'number'
                      : 'text'
                }
                defaultValue={get(k)}
              />
            ))}
            <Select
              label="Cadastro obrigatório"
              name="signup"
              options={{ '': 'Todos', yes: 'Sim', no: 'Não' }}
              defaultValue={get('signup')}
            />
            <Select
              label="Viagem"
              name="trip"
              options={{ '': 'Todas', round: 'Ida e volta', one: 'Só ida' }}
              defaultValue={get('trip')}
            />
            <Select
              name="kind"
              label="Tipo"
              options={{ '': 'Todos', ...kinds }}
              defaultValue={get('kind')}
            />
            <button className="btn full">Aplicar filtros</button>
          </form>
        </Modal>
      )}
    </div>
  )
}
