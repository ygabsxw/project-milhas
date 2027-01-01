import { ArrowLeft, Plus, Save, Trash2 } from 'lucide-react'
import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useApp } from '../app/store'
import { Empty, Field, Select, entries, localTime, utcTime } from '../app/ui'
import {
  cabins,
  categories,
  cents,
  kinds,
  safeLink,
  split,
  type Offer,
  type Tier,
} from '../domain/model'
import { decodeSearch } from './SearchBox'
import './offer-form.css'

const yesNo = { '': 'A confirmar', yes: 'Sim', no: 'Não' }
const units = {
  '': 'A confirmar',
  total: 'Total do grupo ou lote',
  per_person: 'Por pessoa',
  from: 'A partir de',
}
const feeOptions = {
  '': 'A confirmar',
  yes: 'Incluídas ou sem taxa adicional',
  no: 'Informadas separadamente',
}
const seatHint = 'Informe apenas os lugares que você verificou na fonte.'
const maximumMoney = 99_999_999

type GetField = ReturnType<typeof entries>
type TierForm = { key: number; original?: Tier }

const triState = (value?: boolean) => (value === true ? 'yes' : value === false ? 'no' : '')
const readTriState = (value: string) => (value === 'yes' ? true : value === 'no' ? false : undefined)
const decimal = (value?: number, scale = 100) =>
  value === undefined ? '' : String(value / scale).replace('.', ',')
const optional = (value: string) => value || undefined

function whole(value: string, label: string, min = 0, max = 999_999_999) {
  if (!value) return undefined
  if (!/^\d+$/.test(value) || Number(value) < min || Number(value) > max) {
    throw new Error(`Confira o valor inteiro do campo “${label}”.`)
  }
  return Number(value)
}

function moneyField(value: string, label: string) {
  if (!value) return undefined
  const result = cents(value)
  if (result === undefined || result > maximumMoney * 100) {
    throw new Error(`Informe um valor válido de “${label}”, com até duas casas decimais.`)
  }
  return result
}

function rateField(value: string) {
  const [unit, fraction = ''] = value.split(/[.,]/)
  if (!/^\d{1,6}(?:[.,]\d{1,6})?$/.test(value))
    throw new Error('Confira a taxa de câmbio, com até seis casas decimais.')
  const result = Number(unit) * 1_000_000 + Number(fraction.padEnd(6, '0'))
  if (!result) throw new Error('A taxa de câmbio deve ser positiva.')
  return result
}

function airportField(value: string) {
  if (!value) return undefined
  if (!/^[a-z]{3}$/i.test(value)) throw new Error('Informe o código IATA de três letras dos aeroportos.')
  return value.toUpperCase()
}

function readDateTime(value: string, original?: string) {
  return value && value === localTime(original) ? original : utcTime(value)
}

function dateSourceLabel() {
  return (
    new Intl.DateTimeFormat('pt-BR', { timeZoneName: 'short' })
      .formatToParts(new Date())
      .find((part) => part.type === 'timeZoneName')?.value ?? 'horário local'
  )
}

function seedOffer(query: string): Offer {
  const params = new URLSearchParams(query)
  const base: Offer = {
    title: '',
    source: '',
    category: params.has('milhas') ? 'transfer' : 'flight',
    kind: 'announcement',
    freshness: 'manual',
    observedAt: new Date().toISOString(),
  }
  if (!params.has('depart')) return base
  const initial = {
    origins: [],
    destinations: [],
    depart: '',
    adults: 1,
    children: 0,
    infants: 0,
    flex: 0,
    cabin: 'economy' as const,
  }
  const search = decodeSearch(query, initial)
  if (!search.depart) return base
  const origin = search.origins.length === 1 ? search.origins[0] : undefined
  const destination = search.destinations.length === 1 ? search.destinations[0] : undefined
  return {
    ...base,
    kind: 'quote',
    title: origin && destination ? `${origin} → ${destination}` : '',
    origin,
    destination,
    depart: search.depart,
    back: search.back,
    adults: search.adults,
    children: search.children,
    infants: search.infants,
    cabin: search.cabin,
  }
}

function readTiers(field: GetField, tiers: TierForm[]) {
  return tiers.map(({ key }) => {
    const read = (name: string) => field(`tier-${key}-${name}`)
    const bonusBps = moneyField(read('bonus'), 'Bônus da faixa')
    if (bonusBps === undefined) throw new Error('Informe o bônus de cada faixa ou remova a faixa vazia.')
    return {
      bonusBps,
      club: optional(read('club')),
      level: optional(read('level')),
      bank: optional(read('bank')),
    }
  })
}

function readOffer(field: GetField, o: Offer, tiers: TierForm[]): Offer {
  const title = field('title')
  const source = field('source')
  if (!title || !source) throw new Error('Informe um título e a fonte.')
  const url = safeLink(field('url'))
  if (field('url') && (!url || url.length > 2048 || /[\\\r\n\t]/.test(field('url')))) {
    throw new Error('Informe um link HTTPS válido.')
  }
  const observedAt = readDateTime(field('observedAt'), o.observedAt)
  if (!observedAt) throw new Error('Informe quando a oferta foi observada.')
  const startsAt = readDateTime(field('startsAt'), o.startsAt)
  const expiresAt = readDateTime(field('expiresAt'), o.expiresAt)
  if (startsAt && expiresAt && startsAt >= expiresAt)
    throw new Error('A validade precisa terminar depois do início.')
  const origin = airportField(field('origin'))
  const destination = airportField(field('destination'))
  if (origin && origin === destination) throw new Error('Origem e destino precisam ser diferentes.')
  const depart = optional(field('depart'))
  const back = optional(field('back'))
  if (back && depart && back < depart)
    throw new Error('A volta precisa ocorrer na data da ida ou depois dela.')
  const complete = readTriState(field('complete'))
  if (complete && (!origin || !destination || !depart)) {
    throw new Error('Informe rota e data de ida para marcar o itinerário como completo.')
  }
  const kind = field('kind') as Offer['kind']
  const category = field('category') as Offer['category']
  const price = moneyField(field('price'), 'Preço em dinheiro')
  const feesIncluded = readTriState(field('feesIncluded'))
  const fees = feesIncluded === false ? moneyField(field('fees'), 'Taxas') : undefined
  const extras = moneyField(field('extras'), 'Custos adicionais')
  const enteredCurrency = optional(field('currency'))?.toUpperCase()
  if (enteredCurrency && !/^[A-Z]{3}$/.test(enteredCurrency))
    throw new Error('Informe a moeda com três letras, como BRL ou USD.')
  const currency =
    price !== undefined ||
    fees !== undefined ||
    extras !== undefined ||
    (enteredCurrency && enteredCurrency !== 'BRL')
      ? (enteredCurrency ?? 'BRL')
      : undefined

  const fxAmount = field('fxRate')
  const fxSource = field('fxSource')
  const fxAt = readDateTime(field('fxAt'), o.fx?.at)
  const fx =
    currency && currency !== 'BRL' && (fxAmount || fxSource || fxAt)
      ? { rateMicros: rateField(fxAmount), at: fxAt ?? '', source: fxSource }
      : undefined
  if (fx && (!fx.at || !fx.source)) throw new Error('Informe data e fonte junto com a taxa de câmbio.')
  const ratioIn = whole(field('ratioIn'), 'Pontos de origem na paridade', 1)
  const ratioOut = whole(field('ratioOut'), 'Pontos de destino na paridade', 1)
  if ((ratioIn === undefined) !== (ratioOut === undefined))
    throw new Error('Preencha os dois lados da paridade ou mantenha ambos vazios.')

  return {
    ...o,
    title,
    source,
    url,
    kind,
    category,
    observedAt,
    startsAt,
    expiresAt,
    details: optional(field('details')),
    review: field('review') === 'on',
    origin,
    destination,
    depart,
    back,
    complete,
    region: optional(field('region')),
    airline: optional(field('airline')),
    seller: optional(field('seller')),
    cabin: optional(field('cabin')) as Offer['cabin'],
    adults: whole(field('adults'), 'Adultos', 0, 99),
    children: whole(field('children'), 'Crianças', 0, 99),
    infants: whole(field('infants'), 'Bebês', 0, 99),
    seats: whole(field('seats'), 'Lugares confirmados', 0, 99),
    duration: whole(field('duration'), 'Duração', 1, 10_080),
    stops: whole(field('stops'), 'Escalas', 0, 15),
    bags: whole(field('bags'), 'Bagagens incluídas', 0, 99),
    arrivalTime: optional(field('arrivalTime')),
    departureTime: optional(field('departureTime')),
    segments: field('segments')
      .split(/\r?\n/)
      .map((value) => value.trim())
      .filter(Boolean),
    price,
    fees,
    feesIncluded,
    extras,
    currency,
    fx,
    unit: (optional(field('unit')) ?? 'unknown') as Offer['unit'],
    points: whole(field('points'), 'Quantidade de pontos'),
    program: optional(field('program')),
    partner: optional(field('partner')),
    bonusBps: moneyField(field('bonus'), 'Bônus geral'),
    tiers: readTiers(field, tiers),
    requiresRegistration: readTriState(field('requiresRegistration')),
    excluded: split(field('excluded')),
    min: whole(field('min'), 'Mínimo', 1),
    multiple: whole(field('multiple'), 'Múltiplo', 1),
    cap: whole(field('cap'), 'Teto do bônus'),
    usedBonus: whole(field('usedBonus'), 'Bônus já usado'),
    ratioIn,
    ratioOut,
    creditAt: readDateTime(field('creditAt'), o.creditAt),
    validMonths: whole(field('validMonths'), 'Validade dos pontos', 1, 240),
    code: optional(field('code')),
  }
}

const longField = ({
  label,
  name,
  value,
  placeholder,
}: {
  label: string
  name: string
  value?: string
  placeholder?: string
}) => (
  <label className="full">
    {label}
    <textarea name={name} rows={3} maxLength={6000} defaultValue={value} placeholder={placeholder} />
  </label>
)

function ForNumeric({
  label,
  name,
  value,
  max,
  min,
  money = false,
}: {
  label: string
  name: string
  value?: number
  max?: number
  min?: number
  money?: boolean
}) {
  return money ? (
    <Field
      label={label}
      name={name}
      defaultValue={decimal(value)}
      inputMode="decimal"
      placeholder="A confirmar"
      maxLength={16}
    />
  ) : (
    <Field
      label={label}
      name={name}
      defaultValue={value}
      type="number"
      max={max ?? 999_999_999}
      min={min ?? 0}
      placeholder="A confirmar"
    />
  )
}

function Panel({ name, open, children }: { name: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="panel offer-section" open={open}>
      <summary>{name}</summary>
      {children}
    </details>
  )
}

function OfferEditor({
  id,
  original,
  fromSearch,
}: {
  id?: string
  original: Offer
  fromSearch: boolean
}) {
  const { save } = useApp()
  const navigate = useNavigate()
  const o = original
  const { search } = useLocation()
  const [kind, setKind] = useState(o.kind)
  const [category, setCategory] = useState(o.category)
  const [currency, setCurrency] = useState(o.currency ?? 'BRL')
  const [feeMode, setFeeMode] = useState(triState(o.feesIncluded))
  const [tiers, setTiers] = useState<TierForm[]>(
    () => o.tiers?.map((tier, key) => ({ key, original: tier })) ?? [],
  )
  const nextTier = useRef(tiers.length)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const routeRelevant = kind === 'quote' || category === 'flight' || category === 'redemption'
  const mileageRelevant = category !== 'flight'
  const backUrl = id
    ? `/oferta/${id}`
    : fromSearch
      ? (new URLSearchParams(search).get('destinations') ? '/buscar' : '/buscar/explorar') + search
      : mileageRelevant
        ? '/milhas'
        : '/promocoes'
  const title = id
    ? o.review
      ? 'Revisar oferta'
      : 'Editar oferta'
    : fromSearch
      ? 'Registrar cotação'
      : 'Adicionar oferta'
  const timezone = dateSourceLabel()

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    try {
      const data = readOffer(entries(event.currentTarget), o, tiers)
      setSaving(true)
      const result = await save('offer', data, id)
      if (result) navigate(`/oferta/${result}`, { replace: true })
      else setError('A oferta não foi salva. Confira a conexão e tente novamente.')
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Confira os campos preenchidos.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="wrap page offer-form-page stack">
      <Link className="more" to={backUrl}>
        <ArrowLeft size={17} />
        {id ? 'Voltar à oferta' : 'Voltar'}
      </Link>
      <div>
        <h1>{title}</h1>
        <p>
          {fromSearch
            ? 'Revise os dados da busca antes de registrar os valores e a disponibilidade observados.'
            : 'Registre as condições que você conhece. Campos em branco ficam a confirmar.'}
        </p>
      </div>
      <form
        className="stack"
        onSubmit={submit}
        onInvalidCapture={(event) => {
          let parent = (event.target as HTMLElement).closest('details')
          while (parent instanceof HTMLDetailsElement) {
            parent.open = true
            parent = parent.parentElement?.closest('details') ?? null
          }
        }}
      >
        <section className="panel stack">
          <h2>Sobre a oferta</h2>
          <div className="form">
            <Field
              label="Título"
              name="title"
              defaultValue={o.title}
              placeholder="Ex. São Paulo para Lisboa em outubro"
              required
              maxLength={240}
            />
            <Field
              label="Fonte"
              name="source"
              defaultValue={o.source}
              placeholder="Companhia, programa ou site consultado"
              required
              maxLength={180}
            />
            <Select
              label="Categoria"
              name="category"
              options={categories}
              value={category}
              onChange={(event) => setCategory(event.target.value as Offer['category'])}
            />
            <Select
              label="Tipo de registro"
              name="kind"
              options={kinds}
              value={kind}
              onChange={(event) => setKind(event.target.value as Offer['kind'])}
            />
            <Field
              label="Link da fonte (HTTPS)"
              type="url"
              name="url"
              defaultValue={o.url}
              placeholder="https://…"
              maxLength={2048}
            />
            <Field
              label={category === 'transfer' ? 'Programa de destino' : 'Programa de fidelidade'}
              name="program"
              defaultValue={o.program}
              placeholder="Ex. Smiles"
              maxLength={120}
            />
            <Field
              label={`Observada em (${timezone})`}
              name="observedAt"
              type="datetime-local"
              defaultValue={localTime(o.observedAt)}
              required
            />
            <Field
              label={`Início da campanha (${timezone})`}
              name="startsAt"
              type="datetime-local"
              defaultValue={localTime(o.startsAt)}
            />
            <Field
              label={`Fim da validade (${timezone})`}
              name="expiresAt"
              type="datetime-local"
              defaultValue={localTime(o.expiresAt)}
            />
            {longField({
              label: 'Condições e evidências',
              name: 'details',
              value: o.details,
              placeholder: 'Resuma as restrições, regras e informações que verificou.',
            })}
          </div>
          {o.review && (
            <p className="hint">
              Esta oferta está em revisão. Confira a fonte, o preço e o prazo antes de liberar no mural.
            </p>
          )}
          <label>
            <input type="checkbox" name="review" defaultChecked={o.review} />
            Manter em revisão
          </label>
        </section>

        <Panel name="Rota, passageiros e bagagem" open={kind === 'quote' && routeRelevant}>
          <div className="form">
            <Field
              label="Aeroporto de origem"
              name="origin"
              defaultValue={o.origin}
              maxLength={3}
              placeholder="GRU"
            />
            <Field
              label="Aeroporto de destino"
              name="destination"
              defaultValue={o.destination}
              maxLength={3}
              placeholder="LIS"
            />
            <Field label="Data da ida" name="depart" type="date" defaultValue={o.depart} />
            <Field label="Data da volta" name="back" type="date" defaultValue={o.back} />
            <Select
              label="Itinerário completo confirmado"
              name="complete"
              options={yesNo}
              defaultValue={triState(o.complete)}
            />
            <ForNumeric label="Lugares confirmados" name="seats" value={o.seats} max={99} />
            <p className="hint full">{seatHint}</p>
            <details className="full offer-subsection">
              <summary>Horários, cabine e dados do grupo</summary>
              <div className="form">
                <Field label="Região" name="region" defaultValue={o.region} maxLength={120} />
                <Field label="Companhia aérea" name="airline" defaultValue={o.airline} maxLength={120} />
                <Field
                  label="Partida local"
                  name="departureTime"
                  type="time"
                  defaultValue={o.departureTime}
                />
                <Field
                  label="Chegada local"
                  name="arrivalTime"
                  type="time"
                  defaultValue={o.arrivalTime}
                />
                <Select
                  label="Cabine"
                  name="cabin"
                  options={{ '': 'A confirmar', ...cabins }}
                  defaultValue={o.cabin ?? ''}
                />
                <ForNumeric label="Adultos cotados" name="adults" value={o.adults} max={99} />
                <ForNumeric label="Crianças cotadas" name="children" value={o.children} max={99} />
                <ForNumeric label="Bebês cotados" name="infants" value={o.infants} max={99} />
                <ForNumeric
                  label="Duração da ida em minutos"
                  name="duration"
                  value={o.duration}
                  min={1}
                  max={10080}
                />
                <ForNumeric
                  label="Maior número de escalas na ida ou na volta"
                  name="stops"
                  value={o.stops}
                  max={15}
                />
                <ForNumeric label="Bagagens incluídas por pessoa" name="bags" value={o.bags} max={99} />
                <Field label="Vendedor" name="seller" defaultValue={o.seller} maxLength={120} />
                {longField({
                  label: 'Trechos (um por linha)',
                  name: 'segments',
                  value: o.segments?.join('\n'),
                  placeholder: 'GRU 18h20 → LIS 07h10 · TP 088',
                })}
              </div>
            </details>
          </div>
        </Panel>

        <Panel name="Preço, pontos e taxas" open={kind === 'quote' || category === 'purchase'}>
          <div className="form">
            <ForNumeric label="Preço em dinheiro" name="price" value={o.price} money />
            <Field
              label="Moeda"
              name="currency"
              value={currency}
              maxLength={3}
              placeholder="BRL"
              onChange={(event) => setCurrency(event.target.value.toUpperCase())}
            />
            <Select
              label="Unidade do preço"
              name="unit"
              options={units}
              defaultValue={o.unit === 'unknown' ? '' : (o.unit ?? '')}
            />
            <Select
              label="Taxas do preço"
              name="feesIncluded"
              options={feeOptions}
              value={feeMode}
              onChange={(event) => setFeeMode(event.target.value)}
            />
            {feeMode === 'no' && <ForNumeric label="Taxas" name="fees" value={o.fees} money />}
            <ForNumeric label="Custos adicionais" name="extras" value={o.extras} money />
            <p className="hint full">
              Preencha com zero apenas quando você verificou que não há cobrança.
            </p>
            <ForNumeric
              label={category === 'purchase' ? 'Pontos base do lote' : 'Quantidade de pontos'}
              name="points"
              value={o.points}
            />
            {currency && currency !== 'BRL' && (
              <div className="form full offer-subsection">
                <h3 className="full">Conversão opcional para reais</h3>
                <Field
                  label="Reais por unidade da moeda"
                  name="fxRate"
                  inputMode="decimal"
                  defaultValue={decimal(o.fx?.rateMicros, 1_000_000)}
                  maxLength={16}
                />
                <Field
                  label="Fonte do câmbio"
                  name="fxSource"
                  defaultValue={o.fx?.source}
                  maxLength={180}
                />
                <Field
                  label={`Data do câmbio (${timezone})`}
                  type="datetime-local"
                  name="fxAt"
                  defaultValue={localTime(o.fx?.at)}
                />
                <p className="hint full">
                  Deixe os três campos vazios para manter a moeda original sem conversão.
                </p>
              </div>
            )}
          </div>
        </Panel>

        <Panel name="Condições, bônus e crédito" open={category === 'transfer'}>
          <div className="form">
            <Field
              label="Programa de origem ou parceiro"
              name="partner"
              defaultValue={o.partner}
              placeholder="Ex. Livelo"
              maxLength={120}
            />
            <ForNumeric label="Bônus geral (%)" name="bonus" value={o.bonusBps} money />
            <p className="hint full">
              Use o bônus geral quando valer para todos. Informe requisitos específicos nas faixas
              abaixo.
            </p>
            <Select
              label="Exige cadastro prévio"
              name="requiresRegistration"
              options={yesNo}
              defaultValue={triState(o.requiresRegistration)}
            />
            <Field
              label="Programas excluídos (separados por vírgula)"
              name="excluded"
              defaultValue={o.excluded?.join(', ')}
              maxLength={600}
            />
            <ForNumeric label="Mínimo de pontos para participar" name="min" value={o.min} min={1} />
            <ForNumeric label="Múltiplo exigido" name="multiple" value={o.multiple} min={1} />
            <ForNumeric label="Teto de pontos bônus" name="cap" value={o.cap} />
            <ForNumeric label="Bônus já usado do teto" name="usedBonus" value={o.usedBonus} />
            <Field label="Código ou cupom" name="code" defaultValue={o.code} maxLength={120} />
            <ForNumeric label="Pontos de origem na paridade" name="ratioIn" value={o.ratioIn} min={1} />
            <ForNumeric
              label="Pontos de destino na paridade"
              name="ratioOut"
              value={o.ratioOut}
              min={1}
            />
            <Field
              label={`Crédito até (${timezone})`}
              name="creditAt"
              type="datetime-local"
              defaultValue={localTime(o.creditAt)}
            />
            <ForNumeric
              label="Validade do bônus em meses"
              name="validMonths"
              value={o.validMonths}
              min={1}
              max={240}
            />
            <div className="stack full offer-subsection">
              <div className="between">
                <h3>Faixas do bônus</h3>
                <button
                  className="btn outline"
                  type="button"
                  disabled={tiers.length >= 12}
                  onClick={() => setTiers([...tiers, { key: nextTier.current++ }])}
                >
                  <Plus size={16} />
                  Adicionar faixa
                </button>
              </div>
              {tiers.map(({ key, original }, index) => (
                <div className="form offer-tier" key={key}>
                  <div className="between full">
                    <b>Faixa {index + 1}</b>
                    <button
                      type="button"
                      className="icon"
                      aria-label={`Remover faixa ${index + 1}`}
                      onClick={() => setTiers(tiers.filter((tier) => tier.key !== key))}
                    >
                      <Trash2 size={17} />
                    </button>
                  </div>
                  <ForNumeric
                    label="Bônus da faixa (%)"
                    name={`tier-${key}-bonus`}
                    value={original?.bonusBps}
                    money
                  />
                  <Field
                    label="Clube exigido"
                    name={`tier-${key}-club`}
                    defaultValue={original?.club}
                    maxLength={120}
                  />
                  <Field
                    label="Categoria exigida"
                    name={`tier-${key}-level`}
                    defaultValue={original?.level}
                    maxLength={120}
                  />
                  <Field
                    label="Banco exigido"
                    name={`tier-${key}-bank`}
                    defaultValue={original?.bank}
                    maxLength={120}
                  />
                </div>
              ))}
            </div>
          </div>
        </Panel>

        {error && (
          <p className="offer-error" role="alert">
            {error}
          </p>
        )}
        <div className="row offer-actions">
          <button className="btn primary" type="submit" disabled={saving}>
            <Save size={18} />
            {saving ? 'Salvando…' : 'Salvar oferta'}
          </button>
          <Link className="btn outline" to={backUrl}>
            Cancelar
          </Link>
        </div>
      </form>
    </div>
  )
}

export function OfferForm() {
  const { id } = useParams()
  const { search } = useLocation()
  const { rows } = useApp()
  const found = id ? rows('offer').find((row) => row.id === id) : undefined
  if (id && !found)
    return (
      <div className="wrap page">
        <Empty>
          <p>Oferta indisponível ou sem acesso.</p>
          <Link className="btn outline" to="/promocoes">
            Abrir promoções
          </Link>
        </Empty>
      </div>
    )

  return (
    <OfferEditor
      key={id ?? search}
      id={found?.id}
      original={found?.data ?? seedOffer(search)}
      fromSearch={!found && new URLSearchParams(search).has('depart')}
    />
  )
}
