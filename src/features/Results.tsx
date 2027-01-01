import { Comparison, Separate, comparable } from './Comparison'
import { Online } from './Online'
import { Link, useLocation } from 'react-router-dom'
import { useState } from 'react'
import { BellPlus, Plane, SlidersHorizontal } from 'lucide-react'
import { useApp, demo } from '../app/store'
import { Add, Empty, External, Field, Save, entries } from '../app/ui'
import {
  defaultSearch,
  money,
  timestamp,
  passengers,
  norm,
  num,
  dateRange,
  cents,
} from '../domain/model'
import { onRoute, strategies, totalBrl } from '../domain/engine'
import { city } from '../domain/airports'
import { decodeSearch, encodeSearch, SearchBox } from './SearchBox'
import { Card, Price, unit } from './Board'
import { awardSearchSources, cashSearchUrl, externalSearchText } from '../lib/flights'

export function Results() {
  const { rows, tracking, profile, flash } = useApp(),
    { pathname, search } = useLocation()
  const explore = pathname.endsWith('explorar')
  const s = decodeSearch(search, defaultSearch(profile.airports, demo && !explore))
  if (explore) s.destinations = []
  const [tab, select] = useState('Comparar'),
    [sort, order] = useState('equivalent')
  const [f, filter] = useState<Record<string, string>>({})
  const offers = rows('offer')
  const campaigns = offers.map((r) => ({ offer: r.data, registered: tracking(r.id)?.registered }))
  const wallets = rows('wallet').map((r) => r.data)
  const hasQuotes = demo || offers.some(({ data }) => onRoute(data, s))
  const options = offers
    .filter(
      ({ data: o }) =>
        onRoute(o, s) &&
        (tab === 'Comparar' || (tab === 'Milhas') === !!o.points) &&
        (!f.airline || norm(o.airline).includes(norm(f.airline))) &&
        (!f.region || norm(o.region).includes(norm(f.region))) &&
        (!f.program || norm(o.program) === norm(f.program)) &&
        (!f.stops || (o.stops ?? Infinity) <= +f.stops) &&
        (!f.bags || (o.bags ?? -1) >= +f.bags) &&
        (!f.duration || (o.duration ?? Infinity) <= +f.duration) &&
        (!f.hour || (o.departureTime && o.departureTime >= f.hour)) &&
        (!f.until || (o.departureTime && o.departureTime <= f.until)) &&
        (!f.budget ||
          (o.adults === s.adults &&
            o.children === s.children &&
            o.infants === s.infants &&
            (totalBrl(o) ?? Infinity) <= (cents(f.budget) ?? 0))),
    )
    .map((r) => ({ r, plan: strategies(r.data, s, wallets, campaigns, profile)[0] }))
  const amount = (item: (typeof options)[number]) =>
    sort === 'duration'
      ? item.r.data.duration
      : sort === 'cash'
        ? item.plan.cash
        : sort === 'points'
          ? item.r.data.points
          : sort === 'recent'
            ? -Date.parse(item.r.data.observedAt)
            : item.plan.equivalent
  options.sort(
    (a, b) =>
      Number(!!a.plan.reasons.length) - Number(!!b.plan.reasons.length) ||
      (amount(a) ?? Infinity) - (amount(b) ?? Infinity) ||
      (a.r.data.duration ?? Infinity) - (b.r.data.duration ?? Infinity),
  )
  const query = encodeSearch(s)
  const top = (
    <>
      <div className="between">
        <h1>{explore ? 'Explorar destinos' : 'Buscar passagens'}</h1>
        <Link className="more" to={'/familia/alertas' + query}>
          <BellPlus size={17} />
          Criar alerta
        </Link>
      </div>
      {window.innerWidth <= 760 ? (
        <details className="editroute" open={!search}>
          <summary>
            {s.origins.join(', ')} → {s.destinations.join(', ') || 'Qualquer lugar'} · Alterar busca
          </summary>
          <SearchBox key={query} initial={s} />
        </details>
      ) : (
        <SearchBox key={query} initial={s} />
      )}
      {!demo && <Online s={s} />}
    </>
  )
  const history = rows('search').length > 0 && (
    <details className="panel">
      <summary>Buscas recentes</summary>
      {rows('search')
        .slice(0, 6)
        .map((r) => (
          <Link className="line" key={r.id} to={'/buscar' + encodeSearch(r.data)}>
            {r.data.origins.join(', ')} → {city(r.data.destinations[0])} · {dateRange(r.data)} ·{' '}
            {num(passengers(r.data))} viajante{passengers(r.data) === 1 ? '' : 's'}
          </Link>
        ))}
    </details>
  )
  if (!hasQuotes)
    return (
      <div className="wrap page stack">
        {top}
        {history}
      </div>
    )
  return (
    <div className="wrap page stack">
      {top}
      <div className="results">
        <details className="panel filters" open={window.innerWidth > 850}>
          <summary>
            <SlidersHorizontal size={17} /> Filtros
          </summary>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              const read = entries(e.currentTarget)
              filter(
                Object.fromEntries([...new FormData(e.currentTarget).keys()].map((k) => [k, read(k)])),
              )
            }}
          >
            {Object.entries({
              budget: 'Total em reais até',
              bags: 'Malas por pessoa (mín.)',
              stops: 'Escalas (máx.)',
              duration: 'Duração máx. (min)',
              hour: 'Partida a partir de',
              until: 'Partida até',
              airline: 'Companhia',
              program: 'Programa',
              region: 'Região',
            }).map(([k, label], i) => (
              <Field
                key={k}
                label={label}
                name={k}
                type={i < 4 ? 'number' : i < 6 ? 'time' : 'text'}
                step={i === 0 ? '0.01' : undefined}
              />
            ))}
            <button className="btn">Filtrar</button>
            <button
              type="reset"
              className="more"
              onClick={() => {
                filter({})
                order('equivalent')
              }}
            >
              Limpar filtros
            </button>
          </form>
        </details>
        <div className="stack">
          <div className="between">
            <div className="tabs">
              {['Comparar', 'Dinheiro', 'Milhas'].map((t) => (
                <button key={t} onClick={() => select(t)} className={tab === t ? 'active' : ''}>
                  {t}
                </button>
              ))}
            </div>
            <select aria-label="Ordenação" value={sort} onChange={(e) => order(e.target.value)}>
              {Object.entries({
                equivalent: 'Custo equivalente',
                cash: 'Menor desembolso',
                duration: 'Mais rápido',
                recent: 'Mais recente',
                ...(f.program ? { points: 'Menos pontos' } : {}),
              }).map(([k, n]) => (
                <option value={k} key={k}>
                  {n}
                </option>
              ))}
            </select>
          </div>
          <p>
            {options.length} cotações registradas · {passengers(s)} viajante
            {passengers(s) === 1 ? '' : 's'} · {dateRange(s)}
          </p>
          {!explore && tab === 'Comparar' && options.length >= 2 && <Comparison options={options} />}
          {!options.length && (
            <Empty>
              Sem cotações registradas para essa busca. Consulte uma fonte ou ajuste as datas.
            </Empty>
          )}
          {options.map(({ r, plan }, i) => {
            const o = r.data
            return explore ? (
              <Card key={r.id} r={r} />
            ) : (
              <article className="panel flight" key={r.id}>
                <div className="between">
                  <b>
                    {o.airline || o.source} {o.program && ' · ' + o.program}
                  </b>
                  {!i &&
                    options.length > 1 &&
                    options.slice(1).every((c) => comparable(options[0], c)) &&
                    sort === 'equivalent' && <span className="ok">Menor custo equivalente</span>}
                  <Save id={r.id} />
                </div>
                <div className="schedule">
                  <span>
                    <strong>{o.departureTime ?? '—'}</strong>
                    <small>{o.origin}</small>
                  </span>
                  <span className="path">
                    <small>
                      {o.duration
                        ? Math.floor(o.duration / 60) + 'h ' + (o.duration % 60) + 'min'
                        : 'A confirmar'}
                    </small>
                    <i>
                      <Plane size={16} />
                    </i>
                    <small>
                      {o.stops === 0
                        ? 'Direto'
                        : o.stops == null
                          ? 'Escalas a confirmar'
                          : o.stops + ' escala(s)'}
                    </small>
                  </span>
                  <span>
                    <strong>{o.arrivalTime ?? '—'}</strong>
                    <small>{o.destination}</small>
                  </span>
                  <div>
                    <strong>
                      <Price o={o} />
                    </strong>
                    <small>{unit(o)}</small>
                    {o.points != null && plan.equivalent != null && (
                      <b>Equivale a {money(plan.equivalent)}</b>
                    )}
                  </div>
                </div>
                <div className="between">
                  <small>
                    {o.bags ?? '?'} mala{o.bags === 1 ? '' : 's'} · {o.seats ?? '?'} lugares · {o.source}{' '}
                    · {timestamp(o.observedAt)}
                  </small>
                  <Link className="more" to={'/oferta/' + r.id + query}>
                    Ver detalhes
                  </Link>
                </div>
                {!!plan.reasons.length && <small className="warn">{plan.reasons.join(' · ')}</small>}
              </article>
            )
          })}
          <div className="row">
            <Add to={'/nova' + query}>Registrar cotação</Add>
            <button
              className="btn outline"
              onClick={() =>
                navigator.clipboard.writeText(externalSearchText(s)).then(
                  () => flash('Busca copiada'),
                  () => flash('Cópia indisponível'),
                )
              }
            >
              Copiar busca
            </button>
          </div>
          {!explore && tab === 'Comparar' && <Separate s={s} />}
          {(demo || explore) && (
            <details className="panel" open={tab === 'Milhas' || !options.length}>
              <summary>Pesquisar nos sites oficiais</summary>
              <p>
                Consulte o grupo completo e registre pontos e taxas. Sem consulta automática de milhas.
              </p>
              <div className="row">
                <External url={cashSearchUrl}>Google Voos</External>
                {awardSearchSources.map((x) => (
                  <External url={x.url} key={x.name}>
                    {x.name}
                  </External>
                ))}
              </div>
            </details>
          )}
        </div>
      </div>
      {history}
    </div>
  )
}
