import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, CalendarClock, Check, BookmarkPlus } from 'lucide-react'
import { useApp } from '../app/store'
import { Empty, External, Field, Modal, Save, Select, entries, integer } from '../app/ui'
import {
  active,
  cabins,
  categories,
  cents,
  dateRange,
  defaultSearch,
  kinds,
  money,
  num,
  same,
  timestamp,
  type Row,
  type Offer,
  type Search,
} from '../domain/model'
import {
  additional,
  inventory,
  medianDaily,
  perThousand,
  simulate,
  strategies,
  totalBrl,
} from '../domain/engine'
import { decodeSearch, encodeSearch } from './SearchBox'
import { awardSearchSources, pointsCampaignSources } from '../lib/flights'
import { Price, unit } from './Board'

const freshness = {
  manual: 'Registro manual',
  cached: 'Em cache',
  live_observed: 'Consulta observada',
  announced: 'Anunciada',
  stale: 'Desatualizada',
}
const pts = (value?: number) => (value == null ? 'A confirmar' : num(value) + ' pts')
function Simulator({ r }: { r: Row<'offer'> }) {
  const { profile, rows, track, tracking, flash } = useApp()
  const o = r.data,
    t = tracking(r.id)
  const [amount, setAmount] = useState(String(o.points ?? (o.category === 'transfer' ? 50000 : '')))
  const [used, setUsed] = useState(String(o.usedBonus ?? ''))
  const [partner, setPartner] = useState(o.partner ?? '')
  const [cost, setCost] = useState(totalBrl(o) != null ? String(totalBrl(o)! / 100) : '')
  const [other, setOther] = useState(''),
    [otherPoints, setOtherPoints] = useState('')
  const [months, setMonths] = useState('1')
  const transfer = o.category === 'transfer',
    shopping = o.category === 'shopping',
    club = o.category === 'club',
    redemption = o.category === 'redemption'
  const n = integer(amount) ?? 0
  const calc = simulate(o, profile, n, t?.registered, partner, integer(used))
  const acquisition = transfer || club || o.category === 'purchase'
  const total = acquisition ? calc.total : n
  const baseCost = cents(cost),
    multiplier = club ? integer(months) : 1
  const paid =
    baseCost != null && multiplier && Number.isSafeInteger(baseCost * multiplier)
      ? baseCost * multiplier
      : undefined
  const alternative = cents(other)
  const avail = inventory(
    rows('wallet').map((x) => x.data),
    partner,
  )
  const max = avail.reduce((sum, w) => sum + w.points, 0)
  const value = shopping
    ? paid != null && alternative != null && integer(otherPoints) != null
      ? additional(alternative, paid, integer(otherPoints)!, n)
      : undefined
    : redemption
      ? alternative != null && paid != null
        ? perThousand(alternative - paid, n)
        : undefined
      : perThousand(paid, total)
  const sameProgram = rows('offer').filter(
    (x) =>
      x.id !== r.id &&
      same(x.data.program, o.program) &&
      x.data.category === o.category &&
      x.data.points === o.points &&
      active(x.data),
  )
  return (
    <section id="simular" className="stack panel simulator">
      <h2>
        {transfer
          ? 'Simular transferência'
          : shopping
            ? 'Comparar compras'
            : redemption
              ? 'Valor do resgate'
              : 'Simular custo do milheiro'}
      </h2>
      {o.requiresRegistration && (
        <label>
          <input
            type="checkbox"
            checked={!!t?.registered}
            onChange={(e) => void track(r.id, { registered: e.target.checked })}
          />
          Já fiz o cadastro obrigatório
        </label>
      )}
      <div className="form">
        {transfer && (
          <Field
            label="Programa de origem"
            value={partner}
            onChange={(e) => setPartner(e.target.value)}
          />
        )}
        <Field
          label={
            transfer
              ? 'Pontos a transferir'
              : redemption
                ? 'Milhas consumidas'
                : acquisition
                  ? 'Pontos base no período'
                  : 'Pontos recebidos'
          }
          type="number"
          min={1}
          value={amount}
          onChange={(e) => {
            setAmount(e.target.value)
            if (!transfer) setCost('')
          }}
        />
        {acquisition && o.cap != null && (
          <Field
            label="Bônus já usado do teto"
            type="number"
            value={used}
            placeholder="Informe zero se ainda não usou"
            onChange={(e) => setUsed(e.target.value)}
          />
        )}
        {!transfer && (
          <Field
            label={
              club
                ? 'Mensalidade final (R$)'
                : redemption
                  ? 'Parcela em reais com taxas (R$)'
                  : 'Preço final com extras (R$)'
            }
            type="number"
            step="0.01"
            value={cost}
            onChange={(e) => setCost(e.target.value)}
          />
        )}
        {club && (
          <Field
            label="Meses obrigatórios"
            type="number"
            min={1}
            value={months}
            onChange={(e) => setMonths(e.target.value)}
          />
        )}
        {(shopping || redemption) && (
          <Field
            type="number"
            label="Alternativa equivalente (R$)"
            step="0.01"
            value={other}
            onChange={(e) => setOther(e.target.value)}
          />
        )}
        {shopping && (
          <Field
            type="number"
            label="Pontos da alternativa"
            value={otherPoints}
            onChange={(e) => setOtherPoints(e.target.value)}
          />
        )}
      </div>
      {acquisition && (
        <>
          <p>
            Base de {pts(calc.base)} · Bônus de {pts(calc.bonus)}
            {calc.bps != null ? ' na faixa de ' + calc.bps / 100 + '%' : ''}
          </p>
          {!!calc.reasons.length && <p className="warn">{calc.reasons.join(' · ')}</p>}
        </>
      )}
      {transfer && (
        <p>
          {avail.length
            ? 'Saldo informado de ' + pts(max) + (n > max ? ' · insuficiente para a operação' : '')
            : 'Sem saldo informado na origem'}
        </p>
      )}
      <div className="estimate" aria-live="polite">
        <small>
          {transfer
            ? calc.reasons.length
              ? 'Cenário condicional após crédito'
              : 'Previsão após crédito'
            : shopping
              ? 'Custo de mil pontos extras'
              : redemption
                ? 'Valor obtido por mil milhas'
                : 'Custo por mil pontos'}
        </small>
        <h2>{!n ? 'Confira a quantidade' : transfer ? pts(total) : money(value)}</h2>
        {!transfer && (
          <p>
            {money(paid)} · {pts(total)}
          </p>
        )}
      </div>
      {shopping && (
        <small>
          Inclua frete e encargos nas duas opções. Compare o mesmo produto e vendedor. Só há cálculo com
          pontos extras positivos.
        </small>
      )}
      {o.creditAt && (
        <p>Crédito até {timestamp(o.creditAt)}. O crédito futuro não garante disponibilidade.</p>
      )}
      {o.category === 'purchase' && sameProgram.length > 0 && (
        <details>
          <summary>Comparar pacotes do mesmo programa</summary>
          {sameProgram.map((x) => {
            const scenario = simulate(x.data, profile, x.data.points ?? 0, tracking(x.id)?.registered)
            return (
              <Link className="line" to={'/oferta/' + x.id} key={x.id}>
                {x.data.title} · {money(perThousand(totalBrl(x.data), scenario.total))} por mil{' '}
                {scenario.reasons.length ? ' · condicional' : ''}
              </Link>
            )
          })}
        </details>
      )}
      {acquisition && (
        <div className="row">
          <button
            className="btn outline"
            disabled={!t?.transferred && (!n || !total || !!calc.reasons.length || !active(o))}
            onClick={async () => {
              if (
                await track(r.id, {
                  transferred: !t?.transferred,
                  expected: t?.transferred ? undefined : total,
                  credited: false,
                })
              )
                flash(
                  t?.transferred
                    ? 'Acompanhamento removido'
                    : 'Crédito adicionado à carteira como pendente',
                )
            }}
          >
            {t?.transferred ? 'Cancelar acompanhamento' : 'Já fiz a operação'}
          </button>
          {t?.transferred && (
            <label>
              <input
                type="checkbox"
                checked={!!t.credited}
                onChange={(e) => void track(r.id, { credited: e.target.checked })}
              />
              Recebi o crédito de {pts(t.expected)}
            </label>
          )}
        </div>
      )}
    </section>
  )
}
export function quoteSearch(o: Offer): Search {
  return {
    origins: o.origin ? [o.origin] : [],
    destinations: o.destination ? [o.destination] : [],
    depart: o.depart ?? '',
    back: o.back,
    adults: o.adults ?? 1,
    children: o.children ?? 0,
    infants: o.infants ?? 0,
    cabin: o.cabin ?? 'economy',
    flex: 0,
  }
}
function Breakdown({ o }: { o: Offer }) {
  const { rows, tracking, profile } = useApp()
  const { search } = useLocation()
  const s = decodeSearch(search, quoteSearch(o))
  const options = strategies(
    o,
    s,
    rows('wallet').map((r) => r.data),
    rows('offer').map((r) => ({ offer: r.data, registered: tracking(r.id)?.registered })),
    profile,
  )
  return (
    <section className="stack">
      <h2>Custo para a viagem</h2>
      {options.map((p, i) => (
        <div className="panel stack" key={i}>
          <div className="between">
            <h3>{p.label}</h3>
            <span className={!p.reasons.length ? 'ok' : 'warn'}>
              {p.blocked
                ? 'Prazo incompatível'
                : p.reasons.length
                  ? 'Condicional'
                  : 'Viável na consulta'}
            </span>
          </div>
          <div className="form">
            <div>
              <small>Desembolso</small>
              <strong>{money(p.cash)}</strong>
            </div>
            <div>
              <small>Custo equivalente</small>
              <strong>{money(p.equivalent)}</strong>
            </div>
          </div>
          {p.cash != null && p.equivalent != null && o.points != null && (
            <p>
              Inclui {money(p.equivalent - p.cash)} pelo valor alternativo dos pontos existentes.{' '}
              {p.remaining != null ? 'Sobram ' + pts(p.remaining) + ' em ' + o.program + '.' : ''}
            </p>
          )}
          {p.details && (
            <p>
              {p.details} · Crédito até {timestamp(p.after)}
            </p>
          )}
          {p.reasons.length > 0 && <p>{p.reasons.join(' · ')}</p>}
        </div>
      ))}
      {o.origin && o.destination && o.depart && (
        <Link to={'/buscar' + encodeSearch(s)} className="btn">
          Comparar nesta rota
        </Link>
      )}
      <small>Valores calculados com sua carteira. A cotação pode mudar até a emissão.</small>
    </section>
  )
}
function Attach({ r, close }: { r: Row<'offer'>; close: () => void }) {
  const { rows, save } = useApp(),
    nav = useNavigate()
  const trips = rows('trip').filter((t) => t.data.status === 'planned')
  return (
    <Modal title="Adicionar à viagem" close={close}>
      {trips.length ? (
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault()
            const f = entries(e.currentTarget)
            if (
              await save(
                'pick',
                { title: f('title'), details: f('details'), offerId: r.id },
                undefined,
                f('trip'),
              )
            )
              nav('/viagem/' + f('trip'))
          }}
        >
          <Select
            label="Viagem"
            name="trip"
            options={Object.fromEntries(trips.map((t) => [t.id, t.data.name]))}
          />
          <Field
            label="Título compartilhado"
            name="title"
            defaultValue={r.data.title}
            maxLength={240}
            required
          />
          <label>
            Resumo compartilhado
            <textarea name="details" placeholder="Inclua apenas o que todos podem ver" maxLength={500} />
          </label>
          <p>
            Os participantes verão o título e o resumo. Sua carteira e a oferta privada continuam
            restritas a você.
          </p>
          <button className="btn">Adicionar à lista</button>
        </form>
      ) : (
        <Link to="/familia" className="more">
          Crie uma viagem para guardar a alternativa
        </Link>
      )}
    </Modal>
  )
}
export function Detail() {
  const { id } = useParams(),
    { rows, versions, remove, flash } = useApp(),
    nav = useNavigate()
  const [history, set] = useState<Row<'offer'>[]>([])
  const [attach, show] = useState(false)
  const r = rows('offer').find((item) => item.id === id)
  useEffect(() => {
    let mounted = true
    if (id)
      versions(id).then(
        (v) => {
          if (mounted) set(v)
        },
        () => flash('O histórico está indisponível'),
      )
    return () => {
      mounted = false
    }
  }, [id, r?.updated_at])
  if (!r)
    return (
      <Empty>
        Oferta indisponível ou privada para outro titular. <Link to="/promocoes">Ver promoções</Link>
      </Empty>
    )
  const o = r.data,
    editorial = o.kind === 'editorial',
    flight = o.category === 'flight' || o.category === 'redemption',
    program = [...awardSearchSources, ...pointsCampaignSources].find((source) =>
      same(source.name, o.program),
    ),
    simulator = !flight && (!editorial || o.bonusBps != null || !!o.tiers?.length),
    open = active(o) && o.freshness !== 'stale'
  const stat = medianDaily(
    [...rows('offer'), ...history].map((x) => x.data),
    o,
  )
  return (
    <div className="wrap page stack">
      <div className="between">
        <button
          className="more"
          onClick={() => (window.history.state?.idx ? nav(-1) : nav(flight ? '/promocoes' : '/milhas'))}
        >
          <ArrowLeft size={17} /> Voltar
        </button>
        <div className="row">
          {!editorial && (
            <Link className="more" to={'/oferta/' + id + '/editar'}>
              Editar
            </Link>
          )}
          <Save id={r.id} />
        </div>
      </div>
      <div className="detail">
        <section className="stack">
          <div className="hint">
            {categories[o.category]} · {kinds[o.kind]}
            {o.freshness !== 'announced' && ' · ' + freshness[o.freshness]}
          </div>
          <h1>{o.title}</h1>
          {simulator && (
            <button
              className="more jump"
              onClick={() => document.getElementById('simular')?.scrollIntoView()}
            >
              Simular benefício ↓
            </button>
          )}
          {editorial && (
            <div className="stack">
              {(o.origin || o.program) && (
                <b>
                  {[o.origin && o.destination && o.origin + ' → ' + o.destination, o.program]
                    .filter(Boolean)
                    .join(' · ')}
                </b>
              )}
              {(o.points || (o.price != null && (flight || o.category === 'purchase'))) && (
                <h2>
                  <Price o={o} />
                </h2>
              )}
              <div className="row">
                {o.url ? (
                  <External primary url={o.url}>
                    Abrir publicação
                  </External>
                ) : (
                  <small>A fonte não forneceu um link direto.</small>
                )}
                {program && <External url={program.url}>Consultar {program.name}</External>}
              </div>
            </div>
          )}
          {flight && !editorial && (
            <div>
              <h2>
                <Price o={o} />
              </h2>
              <p>
                {unit(o)} ·{' '}
                {o.feesIncluded
                  ? 'Taxas incluídas'
                  : o.fees == null
                    ? 'Taxas a confirmar'
                    : 'Taxas à parte'}{' '}
                · Extras {money(o.extras, o.currency)}
              </p>
            </div>
          )}
          {o.origin && !editorial && (
            <p>
              {o.origin} → {o.destination || 'Destino aberto'} · {dateRange(o)} ·{' '}
              {o.cabin ? cabins[o.cabin] : 'Cabine a confirmar'}
            </p>
          )}
          {o.kind === 'quote' && (
            <div className="panel stack">
              <b>
                {o.airline || o.source} · {o.seller || o.program || 'Vendedor a confirmar'}
              </b>
              {o.segments?.length ? (
                o.segments.map((v, i) => <div key={i}>{v}</div>)
              ) : (
                <p>
                  {o.departureTime || 'Horário a confirmar'} → {o.arrivalTime || 'A confirmar'}
                </p>
              )}
              <small>
                {o.complete ? 'Itinerário completo' : 'Trechos a confirmar'} · {o.seats ?? '?'} lugares ·{' '}
                {o.bags ?? '?'} malas por pessoa · {o.stops ?? '?'} escalas
              </small>
              {o.fx && (
                <small>
                  Câmbio de {o.fx.source} · {o.fx.rateMicros / 1000000} BRL · {timestamp(o.fx.at)}
                </small>
              )}
            </div>
          )}
          {o.details && !editorial && <p className="whitespace-pre-line">{o.details}</p>}
          {o.code && <b>Cupom {o.code}</b>}
          {!flight && !editorial && (
            <div className="stack">
              <b>
                {o.partner && o.partner + ' → '}
                {o.program}
              </b>
              {o.bonusBps != null && <p>Bônus base de {o.bonusBps / 100}%</p>}
              {o.tiers?.map((t, i) => (
                <div key={i} className="line">
                  <Check size={18} />
                  {t.bonusBps / 100}% ·{' '}
                  {[t.club && 'Clube ' + t.club, t.bank, t.level].filter(Boolean).join(' + ')}
                </div>
              ))}
              {o.category === 'transfer' && (
                <p>
                  Paridade {o.ratioIn && o.ratioOut ? o.ratioIn + ' para ' + o.ratioOut : 'a confirmar'}{' '}
                  · Mínimo {pts(o.min)} · Múltiplo {pts(o.multiple)} · Teto de bônus {pts(o.cap)}
                </p>
              )}
              {o.excluded?.length ? <p>Exclusões: {o.excluded.join(', ')}</p> : null}
              {o.validMonths && <p>Validade após crédito de {o.validMonths} meses</p>}
            </div>
          )}
          <div className="line">
            <CalendarClock />
            <span>
              {o.review
                ? o.expiresAt
                  ? Date.parse(o.expiresAt) <= Date.now()
                    ? 'Encerrada'
                    : 'Prazo anunciado até ' + timestamp(o.expiresAt)
                  : 'Prazo não informado pela fonte'
                : !open
                  ? 'Fora de vigência ou desatualizada'
                  : o.expiresAt
                    ? 'Válida até ' + timestamp(o.expiresAt)
                    : 'Validade não informada'}
              <small>
                {o.source} · {editorial ? 'Publicado' : 'Visto'} em {timestamp(o.observedAt)}
              </small>
            </span>
          </div>
          <div className="row">
            {!editorial && (open || o.review) && <External url={o.url} />}
            <button className="btn" onClick={() => show(true)}>
              <BookmarkPlus size={17} />
              Adicionar à viagem
            </button>
            <Link to={'/familia/alertas?offerId=' + r.id} className="more">
              Criar alerta
            </Link>
          </div>
          <details>
            <summary>Histórico de observações</summary>
            {flight && (
              <p>
                {stat.days} dias comparáveis ·{' '}
                {stat.median != null
                  ? 'Mediana dos menores preços diários de ' + money(stat.median)
                  : 'Mínimo de 10 dias para estimar a mediana'}
              </p>
            )}
            {history.length ? (
              history.map((v) => (
                <div className="line" key={v.updated_at}>
                  {timestamp(v.updated_at)} · {v.data.title} · {v.data.source}{' '}
                  {flight ? (
                    <Price o={v.data} />
                  ) : (
                    v.data.bonusBps != null && v.data.bonusBps / 100 + '%'
                  )}
                </div>
              ))
            ) : (
              <small>Nenhuma versão anterior.</small>
            )}
          </details>
          {!editorial && (
            <button
              className="more"
              onClick={async () => {
                if (confirm('Excluir oferta e histórico?')) {
                  await remove(r.id)
                  nav('/promocoes')
                }
              }}
            >
              Excluir oferta
            </button>
          )}
        </section>
        {editorial && !simulator ? (
          <aside className="panel stack">
            <h2>{flight ? 'Como consultar a passagem' : 'Como aproveitar'}</h2>
            <p>
              Abra a publicação de {o.source} para ver as{' '}
              {flight ? 'datas e condições divulgadas' : 'regras de participação'}.
            </p>
            {flight ? (
              <>
                <p>
                  O preço anunciado pode mudar. Confira os lugares e o total com taxas para as suas datas{' '}
                  {o.program ? 'no ' + o.program : 'na companhia'} antes de emitir.
                </p>
                <Link
                  className="more"
                  to={
                    o.origin && o.destination
                      ? '/buscar' +
                        encodeSearch({ ...defaultSearch([o.origin]), destinations: [o.destination] })
                      : '/buscar'
                  }
                >
                  Pesquisar passagens
                </Link>
              </>
            ) : (
              <p>Confira a validade e se é necessário se cadastrar antes de participar.</p>
            )}
            {o.review && (
              <small>Anúncio coletado automaticamente. Nenhuma aprovação sua é necessária.</small>
            )}
          </aside>
        ) : flight ? (
          o.kind === 'quote' ? (
            <Breakdown o={o} />
          ) : (
            <Empty>
              Este anúncio não confirma disponibilidade.{' '}
              <Link className="more" to="/buscar">
                Pesquisar passagens
              </Link>
            </Empty>
          )
        ) : (
          <Simulator r={r} />
        )}
      </div>
      {attach && <Attach r={r} close={() => show(false)} />}
    </div>
  )
}
