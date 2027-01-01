import { useEffect, useState, type FormEvent } from 'react'
import { ArrowRight, Bell, Check, ExternalLink, Plus, Send } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { demo, useApp } from '../app/store'
import { Empty, Field, Modal, Select, entries, integer } from '../app/ui'
import {
  categories,
  cents,
  defaultSearch,
  money,
  num,
  passengers,
  timestamp,
  type AlertRule,
  type Row,
} from '../domain/model'
import {
  confirmTelegramLink,
  createTelegramLink,
  disconnectTelegram,
  getMonitoringStatus,
  type MonitoringStatus,
} from '../lib/monitor'
import { decodeSearch } from './SearchBox'
import './alerts.css'

type StoredRule = AlertRule & { previousMode?: 'immediate' | 'digest' }
const modes = { immediate: 'Assim que possível', digest: 'Resumo diário', off: 'Pausado' }
const modeText = { immediate: 'Imediato', digest: 'Resumo diário', off: 'Pausado' }

function RuleEditor({
  initial,
  linked,
  id,
  close,
}: {
  initial: Partial<AlertRule>
  linked: boolean
  id?: string
  close: () => void
}) {
  const { flash, rows, save } = useApp()
  const [busy, setBusy] = useState(false)
  const trips = Object.fromEntries(rows('trip').map(({ id, data }) => [id, data.name]))
  const amount = (value?: number) => (value == null ? undefined : (value / 100).toFixed(2))

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const input = entries(event.currentTarget)
    const optional = (key: string) => input(key) || undefined
    const mode = input('mode') as AlertRule['mode']
    const quietFrom = integer(input('quietFrom'))
    const quietTo = integer(input('quietTo'))
    const from = optional('from')
    const to = optional('to')
    const program = optional('program')
    if (input('maxPoints') && !program)
      return flash('Informe o programa para limitar o número de pontos.')
    if (from && to && from > to) return flash('Revise o período da viagem.')
    if (
      (quietFrom === undefined) !== (quietTo === undefined) ||
      (quietFrom !== undefined && quietFrom === quietTo)
    ) {
      return flash('Informe duas horas diferentes para definir o silêncio.')
    }
    if (!input('name')) return flash('Informe um nome para o alerta.')
    setBusy(true)
    const saved = await save(
      'alert',
      {
        name: input('name'),
        mode,
        telegram: input('telegram') === 'on',
        category: optional('category') as AlertRule['category'],
        origin: optional('origin')?.toUpperCase(),
        destination: optional('destination')?.toUpperCase(),
        region: optional('region'),
        program,
        partner: optional('partner'),
        maxPrice: cents(input('maxPrice')),
        maxPoints: integer(input('maxPoints')),
        minBonusBps: cents(input('minBonusBps')),
        maxPerThousand: cents(input('maxPerThousand')),
        minSeats: integer(input('minSeats')),
        from,
        to,
        tripId: optional('tripId'),
        quietFrom,
        quietTo,
      },
      id,
    )
    setBusy(false)
    if (saved) {
      flash(id ? 'Alerta atualizado.' : 'Alerta criado.')
      close()
    }
  }

  return (
    <Modal title={id ? 'Editar alerta' : 'Criar alerta'} close={close}>
      <form className="stack" onSubmit={submit}>
        <Field
          label="Nome do alerta"
          name="name"
          maxLength={120}
          required
          defaultValue={initial.name}
          placeholder="Ex. Passagens para Recife"
        />
        <div className="form">
          <Select
            label="Categoria"
            name="category"
            options={{ '': 'Todas as categorias', ...categories }}
            defaultValue={initial.category ?? ''}
          />
          <Select
            label="Viagem acompanhada"
            name="tripId"
            options={{ '': 'Qualquer viagem', ...trips }}
            defaultValue={initial.tripId ?? ''}
          />
          <Field
            label="Aeroporto de origem"
            name="origin"
            placeholder="Ex. GRU"
            maxLength={3}
            pattern="[A-Za-z]{3}"
            defaultValue={initial.origin}
          />
          <Field
            label="Aeroporto de destino"
            name="destination"
            placeholder="Ex. REC"
            maxLength={3}
            pattern="[A-Za-z]{3}"
            defaultValue={initial.destination}
          />
          <Field
            label="Preço total máximo (R$)"
            name="maxPrice"
            inputMode="decimal"
            pattern="[0-9]{1,10}([.,][0-9]{1,2})?"
            defaultValue={amount(initial.maxPrice)}
          />
          <Select
            label="Frequência"
            name="mode"
            options={modes}
            defaultValue={initial.mode ?? 'immediate'}
          />
        </div>
        <details open={initial.program || initial.from || initial.to ? true : undefined}>
          <summary>Mais condições</summary>
          <div className="form">
            <Field
              label="Programa de fidelidade"
              name="program"
              maxLength={120}
              defaultValue={initial.program}
              placeholder="Ex. Smiles"
            />
            <Field
              label="Parceiro"
              name="partner"
              maxLength={120}
              defaultValue={initial.partner}
              placeholder="Ex. Livelo"
            />
            <Field
              label="Região do destino"
              name="region"
              maxLength={100}
              defaultValue={initial.region}
            />
            <Field
              label="Pontos máximos no total"
              name="maxPoints"
              type="number"
              max={999999999999}
              defaultValue={initial.maxPoints}
            />
            <Field
              label="Mínimo de assentos confirmados"
              name="minSeats"
              type="number"
              max={99}
              defaultValue={initial.minSeats}
            />
            <Field
              label="Bônus mínimo aplicável (%)"
              name="minBonusBps"
              inputMode="decimal"
              pattern="[0-9]{1,5}([.,][0-9]{1,2})?"
              defaultValue={amount(initial.minBonusBps)}
            />
            <Field
              label="Custo máximo por mil pontos (R$)"
              name="maxPerThousand"
              inputMode="decimal"
              pattern="[0-9]{1,10}([.,][0-9]{1,2})?"
              defaultValue={amount(initial.maxPerThousand)}
            />
            <Field label="Viajar a partir de" name="from" type="date" defaultValue={initial.from} />
            <Field label="Viajar até" name="to" type="date" defaultValue={initial.to} />
          </div>
        </details>
        <label>
          <input
            name="telegram"
            type="checkbox"
            defaultChecked={initial.telegram}
            disabled={!linked && !initial.telegram}
          />{' '}
          Receber também no Telegram
        </label>
        {!linked && (
          <small>
            A central da Avoa recebe os alertas. Para receber no Telegram, vincule a conversa privada na
            tela de Alertas.
          </small>
        )}
        {(linked || initial.telegram) && (
          <details open={initial.quietFrom !== undefined ? true : undefined}>
            <summary>Horário de silêncio no Telegram</summary>
            <div className="form">
              <Field
                name="quietFrom"
                label="A partir da hora (0–23)"
                type="number"
                max={23}
                defaultValue={initial.quietFrom}
              />
              <Field
                name="quietTo"
                label="Até a hora (0–23)"
                type="number"
                max={23}
                defaultValue={initial.quietTo}
              />
            </div>
            <small>
              Usa o fuso do seu perfil. O resumo diário fica disponível para envio a partir das 9h.
            </small>
          </details>
        )}
        <button className="btn" disabled={busy}>
          {busy ? 'Salvando…' : 'Salvar alerta'}
        </button>
      </form>
    </Modal>
  )
}

function TelegramControl({
  status,
  setStatus,
}: {
  status?: MonitoringStatus['telegram']
  setStatus: (value: MonitoringStatus['telegram']) => void
}) {
  const { session } = useApp()
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function refresh() {
    const info = await getMonitoringStatus()
    setStatus(info.telegram)
  }

  async function perform(operation: () => Promise<unknown>) {
    setBusy(true)
    setError('')
    try {
      await operation()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível acessar o canal.')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (demo) return
    let mounted = true
    getMonitoringStatus()
      .then((info) => {
        if (mounted) setStatus(info.telegram)
      })
      .catch(() => {
        if (mounted) setError('Canal remoto indisponível. Você ainda pode usar a central de avisos.')
      })
    return () => {
      mounted = false
    }
  }, [])

  return (
    <section className="panel stack" aria-labelledby="telegram-heading">
      <div className="row notices-icon-heading">
        <span className="notices-icon">
          <Send size={19} aria-hidden="true" />
        </span>
        <div>
          <h3 id="telegram-heading">Telegram</h3>
          <small>
            {demo
              ? 'Envio desativado na demonstração.'
              : 'Opcional. Os avisos chegam em conversa privada, sem criar grupo.'}
          </small>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {!demo && !status && !error && <small role="status">Consultando conexão…</small>}
      {!demo && !status && error && (
        <button className="btn outline" disabled={busy} onClick={() => perform(refresh)}>
          Consultar novamente
        </button>
      )}
      {status && !status.configured && (
        <>
          <p>O Telegram ainda está desligado. Seus alertas continuam na central de avisos.</p>
          {session.role === 'admin' && (
            <details>
              <summary>Como ativar o bot da Avoa</summary>
              <p>
                Abra o{' '}
                <a className="more" target="_blank" rel="noreferrer" href="https://t.me/BotFather">
                  @BotFather
                </a>{' '}
                e envie <b>/newbot</b> uma vez. Escolha o nome e o usuário do bot.
              </p>
              <p>
                Configure o token, o usuário e o webhook no servidor da Avoa. Guarde o token em segredo.
                Depois, cada pessoa pode vincular sua própria conversa aqui.
              </p>
            </details>
          )}
        </>
      )}
      {status?.configured && !status.linked && (
        <p>
          Gere o link, abra o Telegram e toque em Iniciar. Volte aqui, consulte e confirme o vínculo.
          Depois marque “Receber também no Telegram” no alerta desejado.
        </p>
      )}
      {status?.linked && (
        <small>Marque “Receber também no Telegram” em cada alerta que deseja receber por lá.</small>
      )}
      {status?.linked && (
        <div className="between">
          <span className="ok">Conta vinculada</span>
          <button
            className="btn outline"
            disabled={busy}
            onClick={() =>
              perform(async () => {
                await disconnectTelegram()
                setUrl('')
                await refresh()
              })
            }
          >
            Desvincular
          </button>
        </div>
      )}
      {status?.configured && !status.linked && (
        <>
          {!url && (
            <button
              className="btn outline"
              disabled={busy}
              onClick={() =>
                perform(async () => {
                  setUrl(await createTelegramLink())
                  await refresh()
                })
              }
            >
              Gerar link de vínculo
            </button>
          )}
          {url && (
            <>
              <p>Inicie o bot pelo link e volte para confirmar o chat. O link vale por dez minutos.</p>
              <div className="row">
                <a className="btn outline" href={url} target="_blank" rel="noreferrer">
                  Abrir Telegram <ExternalLink size={16} />
                </a>
                <button className="btn outline" disabled={busy} onClick={() => perform(refresh)}>
                  Consultar vínculo
                </button>
              </div>
            </>
          )}
          {status.pendingChat && (
            <div className="between">
              <span>
                Chat aguardando confirmação <strong className="chat-suffix">{status.pendingChat}</strong>
              </span>
              <button
                className="btn"
                disabled={busy}
                onClick={() =>
                  perform(async () => {
                    await confirmTelegramLink()
                    setUrl('')
                    await refresh()
                  })
                }
              >
                Confirmar vínculo
              </button>
            </div>
          )}
        </>
      )}
    </section>
  )
}

function ruleDetails(rule: AlertRule, tripName?: string) {
  const route = [rule.origin, rule.destination].filter(Boolean).join(' → ')
  return (
    [
      route,
      tripName,
      rule.category && categories[rule.category],
      rule.program,
      rule.region,
      rule.maxPrice !== undefined && 'Até ' + money(rule.maxPrice),
      rule.maxPoints !== undefined && num(rule.maxPoints) + ' pontos no total',
      rule.minBonusBps !== undefined && 'Bônus mínimo de ' + num(rule.minBonusBps / 100) + '%',
    ]
      .filter(Boolean)
      .join(' · ') || 'Todas as oportunidades monitoradas'
  )
}

export function Alerts() {
  const { flash, rows, profile, remove, save } = useApp()
  const [telegram, setTelegram] = useState<MonitoringStatus['telegram']>()
  const [params, setParams] = useSearchParams()
  const route = params.toString()
  const [editor, setEditor] = useState<{ initial: Partial<AlertRule>; id?: string }>()
  const [dismissedRoute, setDismissedRoute] = useState('')
  const [deleteId, setDeleteId] = useState('')
  const [processingId, setProcessingId] = useState('')
  const trip = rows('trip').find(({ id }) => id === params.get('tripId'))
  const offer = rows('offer').find(({ id }) => id === params.get('offerId'))?.data
  const search = params.has('origins') ? decodeSearch(route, defaultSearch(profile.airports)) : undefined
  const seeded = trip
    ? { tripId: trip.id, name: trip.data.name, category: 'flight' as const }
    : offer
      ? {
          name: offer.title.slice(0, 120),
          origin: offer.origin,
          destination: offer.destination,
          program: offer.program,
          partner: offer.partner,
          category: offer.category,
        }
      : search
        ? {
            name: 'Alerta de passagem',
            category: 'flight' as const,
            origin: search.origins[0],
            destination: search.destinations[0],
            minSeats: passengers(search),
            from: search.depart,
            to: search.back,
          }
        : undefined
  const dialog =
    editor || (seeded && route !== dismissedRoute ? { initial: seeded, id: undefined } : undefined)
  const alerts = rows('alert')

  function close() {
    setEditor(undefined)
    setDismissedRoute(route)
    if (params.has('tripId') || params.has('offerId') || params.has('origins'))
      setParams({}, { replace: true })
  }

  async function toggle(row: Row<'alert'>) {
    setProcessingId(row.id)
    const rule = row.data as StoredRule
    const paused = rule.mode === 'off'
    const next: StoredRule = {
      ...rule,
      mode: paused ? (rule.previousMode ?? 'immediate') : 'off',
      previousMode: paused ? undefined : rule.mode === 'digest' ? 'digest' : 'immediate',
    }
    if (await save('alert', next, row.id)) flash(paused ? 'Alerta reativado.' : 'Alerta pausado.')
    setProcessingId('')
  }

  return (
    <section className="stack alert-workspace" aria-labelledby="alerts-heading">
      <div className="between">
        <div>
          <h2 id="alerts-heading">Alertas de viagem</h2>
          <p>Acompanhe novas oportunidades por rota, preço ou programa.</p>
        </div>
        <button className="btn" onClick={() => setEditor({ initial: {} })}>
          <Plus size={18} /> Criar alerta
        </button>
      </div>
      <div className="alert-columns">
        <div>
          {alerts.length ? (
            <ul className="alerts-list">
              {alerts.map((row) => {
                const rule = row.data
                const trip = rows('trip').find(({ id }) => id === rule.tripId)?.data
                const pausedByTrip = rule.tripId && trip?.status !== 'planned' && rule.mode !== 'off'
                return (
                  <li className="alert-line" key={row.id}>
                    <div className="stack alert-line-title">
                      <h3>{rule.name}</h3>
                      <p>{ruleDetails(rule, trip?.name)}</p>
                      <small>
                        {pausedByTrip ? 'Aguardando viagem planejada' : modeText[rule.mode]}
                        {rule.telegram ? ' · Central e Telegram' : ' · Central de avisos'}
                      </small>
                    </div>
                    <div className="row alert-actions">
                      <button
                        className="btn outline"
                        type="button"
                        disabled={processingId === row.id}
                        onClick={() => toggle(row)}
                      >
                        {rule.mode === 'off' ? 'Reativar' : 'Pausar'}
                      </button>
                      <button
                        className="more"
                        type="button"
                        onClick={() => setEditor({ initial: rule, id: row.id })}
                      >
                        Editar
                      </button>
                      <button
                        className="more alert-delete"
                        type="button"
                        onClick={() => setDeleteId(row.id)}
                      >
                        Excluir
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>
          ) : (
            <Empty>
              <Bell size={24} />
              <p>Crie um alerta para receber avisos quando aparecer uma condição compatível.</p>
            </Empty>
          )}
        </div>
        <TelegramControl status={telegram} setStatus={setTelegram} />
      </div>
      {dialog && (
        <RuleEditor
          linked={!!telegram?.configured && telegram.linked}
          key={dialog.id ?? route}
          initial={dialog.initial}
          id={dialog.id}
          close={close}
        />
      )}
      {deleteId && (
        <Modal title="Excluir alerta?" close={() => setDeleteId('')}>
          <div className="stack">
            <p>As próximas oportunidades desse alerta deixarão de gerar avisos.</p>
            <div className="row">
              <button className="btn outline" onClick={() => setDeleteId('')}>
                Cancelar
              </button>
              <button
                className="btn"
                onClick={async () => {
                  await remove(deleteId)
                  setDeleteId('')
                }}
              >
                Excluir alerta
              </button>
            </div>
          </div>
        </Modal>
      )}
    </section>
  )
}

export function Notices() {
  const { rows, save } = useApp()
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [reading, setReading] = useState('')
  const notices = rows('notice')
    .slice()
    .sort((a, b) => b.data.createdAt.localeCompare(a.data.createdAt))
  const unread = notices.filter(({ data }) => !data.readAt)
  const offers = new Set(rows('offer').map(({ id }) => id))
  const visible = unreadOnly ? unread : notices

  async function markRead(notice: Row<'notice'>) {
    setReading(notice.id)
    await save('notice', { ...notice.data, readAt: new Date().toISOString() }, notice.id)
    setReading('')
  }

  return (
    <section className="wrap page stack notice-center" aria-labelledby="notices-heading">
      <div>
        <h1 id="notices-heading">Central de avisos</h1>
        <p>Oportunidades que correspondem às suas regras, organizadas pela data do aviso.</p>
      </div>
      <div className="tabs" role="group" aria-label="Filtrar avisos">
        <button
          type="button"
          className={unreadOnly ? '' : 'active'}
          aria-pressed={!unreadOnly}
          onClick={() => setUnreadOnly(false)}
        >
          Todas
        </button>
        <button
          type="button"
          className={unreadOnly ? 'active' : ''}
          aria-pressed={unreadOnly}
          onClick={() => setUnreadOnly(true)}
        >
          Não lidas ({unread.length})
        </button>
      </div>
      {visible.length ? (
        <ul className="alerts-list">
          {visible.map((notice) => {
            const { title, message, createdAt, readAt, offerId } = notice.data
            const target = (notice.data as typeof notice.data & { target?: string }).target
            return (
              <li className="alert-line notice-line" key={notice.id}>
                <div className="row notices-icon-heading">
                  <span className="notices-icon">
                    <Bell size={18} aria-hidden="true" />
                  </span>
                  <div className="stack alert-line-title">
                    <small>
                      {readAt ? 'Lida' : 'Nova'} · {timestamp(createdAt)}
                    </small>
                    <h3>{title}</h3>
                    <p>{message}</p>
                  </div>
                </div>
                <div className="row alert-actions">
                  {target === 'wallet' && (
                    <Link className="more" to="/familia/carteira">
                      Ver carteira <ArrowRight size={16} />
                    </Link>
                  )}
                  {offers.has(offerId) && (
                    <Link className="more" to={'/oferta/' + offerId}>
                      Ver oferta <ArrowRight size={16} />
                    </Link>
                  )}
                  {!readAt && (
                    <button
                      className="btn outline"
                      disabled={reading === notice.id}
                      onClick={() => markRead(notice)}
                    >
                      <Check size={16} /> Marcar como lida
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <Empty>
          <Bell size={24} />
          <p>
            {unreadOnly
              ? 'Você está em dia com os avisos.'
              : 'As oportunidades detectadas pelos seus alertas aparecerão aqui.'}
          </p>
          <Link className="more" to="/familia/alertas">
            Gerenciar alertas <ArrowRight size={16} />
          </Link>
        </Empty>
      )}
    </section>
  )
}
