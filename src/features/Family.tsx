import { useState, type FormEvent } from 'react'
import { CircleCheck, Coins, Pencil, Plus, ShieldCheck, Trash2 } from 'lucide-react'
import { Link, NavLink, Route, Routes } from 'react-router-dom'
import { useApp } from '../app/store'
import { Empty, Field, Modal, entries, integer } from '../app/ui'
import { airportsValid } from '../domain/airports'
import {
  cents,
  isoDay,
  money,
  norm,
  num,
  shortDate,
  split,
  timestamp,
  type Row,
  type Wallet,
} from '../domain/model'
import { Alerts } from './Alerts'
import { Trips } from './Trips'
import { AccountSecurity } from './AccountSecurity'
import './family.css'

const sections = [
  ['/familia', 'Viagens'],
  ['/familia/carteira', 'Carteira'],
  ['/familia/alertas', 'Alertas'],
  ['/familia/perfil', 'Perfil'],
] as const

export function Family() {
  return (
    <div className="wrap page stack family">
      <h1>Meu espaço</h1>
      <div className="tabs family-tabs" role="navigation" aria-label="Áreas do meu espaço">
        {sections.map(([to, title]) => (
          <NavLink key={to} to={to} end>
            {title}
          </NavLink>
        ))}
      </div>
      <Routes>
        <Route index element={<Trips />} />
        <Route path="carteira" element={<WalletPage />} />
        <Route path="alertas" element={<Alerts />} />
        <Route path="perfil" element={<ProfilePage />} />
        <Route
          path="*"
          element={
            <Empty>
              Área indisponível.{' '}
              <Link className="more" to="/familia">
                Ver viagens
              </Link>
            </Empty>
          }
        />
      </Routes>
    </div>
  )
}

function uniqueList(value: string) {
  return [...new Map(split(value).map((item) => [norm(item), item])).values()]
}

function validTimezone(value: string) {
  try {
    return Boolean(new Intl.DateTimeFormat('pt-BR', { timeZone: value }).resolvedOptions().timeZone)
  } catch {
    return false
  }
}

function ProfilePage() {
  const { profile, session, save, rows, flash } = useApp()
  const current = rows('profile')[0]
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const field = entries(event.currentTarget)
    const airports = uniqueList(field('airports').toUpperCase())
    if (!airportsValid(airports))
      return flash('Use códigos de aeroporto com três letras, separados por vírgula.')
    if (!validTimezone(field('timezone')))
      return flash('Informe um fuso válido, como America/Sao_Paulo.')
    setSaving(true)
    const id = await save(
      'profile',
      {
        name: field('name'),
        airports,
        programs: uniqueList(field('programs')),
        banks: uniqueList(field('banks')),
        clubs: uniqueList(field('clubs')),
        levels: uniqueList(field('levels')),
        timezone: field('timezone'),
        preferences: field('preferences') || undefined,
      },
      current?.id,
    )
    setSaving(false)
    if (id) flash('Perfil atualizado.')
  }

  return (
    <section className="family-profile stack" aria-labelledby="profile-heading">
      <div className="family-heading">
        <h2 id="profile-heading">Meu perfil</h2>
        <p>
          Seus aeroportos agilizam buscas. Bancos, clubes e categorias ajudam a verificar campanhas de
          pontos.
        </p>
      </div>
      <AccountSecurity email={session.email} />
      <form className="panel form" onSubmit={submit}>
        <Field
          label="Nome"
          name="name"
          autoComplete="given-name"
          required
          maxLength={120}
          defaultValue={profile.name || session.displayName}
        />
        <Field
          label="Aeroportos preferidos"
          name="airports"
          maxLength={120}
          placeholder="GRU, VCP"
          defaultValue={profile.airports.join(', ')}
        />
        <Field
          label="Programas de pontos e milhas"
          name="programs"
          maxLength={300}
          placeholder="Livelo, Smiles"
          defaultValue={profile.programs.join(', ')}
        />
        <Field
          label="Bancos e parceiros"
          name="banks"
          maxLength={300}
          placeholder="Separe por vírgulas"
          defaultValue={profile.banks.join(', ')}
        />
        <Field
          label="Clubes ativos"
          name="clubs"
          maxLength={300}
          placeholder="Smiles, LATAM Pass"
          defaultValue={profile.clubs.join(', ')}
        />
        <Field
          label="Categorias de fidelidade"
          name="levels"
          maxLength={300}
          placeholder="Diamante, Gold"
          defaultValue={profile.levels.join(', ')}
        />
        <Field
          label="Fuso horário"
          name="timezone"
          required
          maxLength={80}
          placeholder="America/Sao_Paulo"
          defaultValue={profile.timezone}
        />
        <label className="full">
          Preferências de viagem
          <textarea name="preferences" rows={3} maxLength={1000} defaultValue={profile.preferences} />
        </label>
        <div className="full row">
          <button className="btn" disabled={saving}>
            {saving ? 'Salvando…' : 'Salvar perfil'}
          </button>
          <small className="hint">
            <ShieldCheck size={16} /> Preferências privadas
          </small>
        </div>
      </form>
    </section>
  )
}

function forMoneyInput(value?: number) {
  return value == null ? '' : (value / 100).toFixed(2).replace('.', ',')
}

function WalletForm({ row, close }: { row?: Row<'wallet'>; close: () => void }) {
  const { save, flash } = useApp()
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const field = entries(event.currentTarget)
    const program = field('program')
    const points = integer(field('points'))
    const valuation = cents(field('valuation'))
    const cost = cents(field('cost'))
    if (!program || points == null) return flash('Informe o programa e um saldo inteiro de pontos.')
    if ((field('valuation') && valuation == null) || (field('cost') && cost == null)) {
      return flash('Informe os valores em reais, com até duas casas decimais.')
    }
    const data: Wallet = { program, points, expires: field('expires') || undefined, valuation, cost }
    setSaving(true)
    const id = await save('wallet', data, row?.id)
    setSaving(false)
    if (id) {
      close()
      flash(row ? 'Lote atualizado.' : 'Lote adicionado.')
    }
  }

  return (
    <Modal title={row ? 'Editar lote' : 'Adicionar pontos'} close={close}>
      <form className="form" onSubmit={submit}>
        <Field
          label="Programa"
          name="program"
          maxLength={120}
          required
          defaultValue={row?.data.program}
        />
        <Field
          label="Saldo em pontos"
          name="points"
          type="number"
          min={0}
          max={999999999999}
          step={1}
          required
          defaultValue={row?.data.points}
        />
        <Field
          label="Vencimento (opcional)"
          name="expires"
          type="date"
          defaultValue={row?.data.expires}
        />
        <Field
          label="Valor de 1.000 pontos (R$)"
          name="valuation"
          inputMode="decimal"
          placeholder="20,00"
          defaultValue={forMoneyInput(row?.data.valuation)}
        />
        <Field
          label="Custo pago pelo lote (R$)"
          name="cost"
          inputMode="decimal"
          defaultValue={forMoneyInput(row?.data.cost)}
        />
        <small className="full">
          O valor que você atribui a 1.000 pontos entra na comparação com passagens em dinheiro.
        </small>
        <div className="full row">
          <button className="btn" disabled={saving}>
            {saving ? 'Salvando…' : 'Salvar lote'}
          </button>
          <button type="button" className="btn outline" onClick={close}>
            Cancelar
          </button>
        </div>
      </form>
    </Modal>
  )
}

function CreditTracking() {
  const { rows, track, flash } = useApp()
  const [updating, setUpdating] = useState<string>()
  const offers = new Map(rows('offer').map((row) => [row.id, row.data]))
  const pending = rows('tracking').filter(({ data }) => data.transferred && !data.credited)
  if (!pending.length) return null

  return (
    <section className="stack" aria-labelledby="credit-heading">
      <div className="family-heading">
        <h3 id="credit-heading">Créditos aguardados</h3>
        <p>Atualize o saldo da carteira depois de conferir o crédito no programa.</p>
      </div>
      <ul className="family-ledger">
        {pending.map(({ id, data }) => {
          const campaign = offers.get(data.offerId)
          return (
            <li className="between" key={id}>
              <div>
                {campaign ? (
                  <Link className="more" to={'/oferta/' + data.offerId}>
                    {campaign.title}
                  </Link>
                ) : (
                  <b>Campanha indisponível</b>
                )}
                <small>
                  {data.expected != null
                    ? `${num(data.expected)} pontos previstos`
                    : 'Quantidade a confirmar'}
                  {' · '}
                  {campaign?.creditAt
                    ? `Crédito previsto até ${shortDate(campaign.creditAt)}`
                    : 'Prazo a confirmar'}
                </small>
              </div>
              <button
                className="btn outline"
                disabled={updating === id}
                onClick={async () => {
                  setUpdating(id)
                  if (await track(data.offerId, { credited: true })) flash('Crédito registrado.')
                  setUpdating(undefined)
                }}
              >
                <CircleCheck size={16} /> Marcar como creditado
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function WalletPage() {
  const { rows, remove } = useApp()
  const [edit, setEdit] = useState<Row<'wallet'> | 'new'>()
  const [deleteRow, setDeleteRow] = useState<Row<'wallet'>>()
  const [deleting, setDeleting] = useState(false)
  const today = isoDay()
  const grouped = new Map<string, { program: string; lots: Row<'wallet'>[] }>()
  for (const row of rows('wallet')) {
    const key = norm(row.data.program)
    const previous = grouped.get(key)
    if (previous) previous.lots.push(row)
    else grouped.set(key, { program: row.data.program, lots: [row] })
  }
  const sections = [...grouped.values()].sort((a, b) => a.program.localeCompare(b.program, 'pt-BR'))

  return (
    <section className="stack" aria-labelledby="wallet-heading">
      <div className="between">
        <div className="family-heading">
          <h2 id="wallet-heading">Minha carteira</h2>
          <p>Cadastre os saldos por lote para acompanhar vencimentos e comparar emissões.</p>
        </div>
        <button className="btn" onClick={() => setEdit('new')}>
          <Plus size={18} /> Adicionar pontos
        </button>
      </div>
      {sections.length === 0 && (
        <Empty>
          <Coins aria-hidden="true" /> Sua carteira está vazia. Adicione os pontos de um programa para
          começar.
        </Empty>
      )}
      <div className="wallet-grid">
        {sections.map(({ program, lots }) => {
          const sorted = lots.sort((a, b) =>
            (a.data.expires ?? '9999').localeCompare(b.data.expires ?? '9999'),
          )
          const validLots = sorted.filter(({ data }) => !data.expires || data.expires >= today)
          const points = validLots.reduce((sum, row) => sum + row.data.points, 0)
          const nearest = validLots.find(({ data }) => data.expires && data.points > 0)?.data.expires
          return (
            <article className="panel wallet-panel" key={program}>
              <div className="wallet-summary">
                <h3>{program}</h3>
                <strong>
                  {num(points)} <span>pontos</span>
                </strong>
                <small>
                  {nearest
                    ? `Próximo vencimento em ${shortDate(nearest)}`
                    : 'Sem vencimento próximo informado'}
                </small>
              </div>
              <ul className="family-ledger">
                {sorted.map((row) => (
                  <li className="between" key={row.id}>
                    <div>
                      <b>{num(row.data.points)} pontos</b>
                      <small>
                        {row.data.expires
                          ? `${row.data.expires < today ? 'Venceu em' : 'Vence em'} ${shortDate(row.data.expires)}`
                          : 'Sem data de vencimento'}
                      </small>
                      <small>
                        {row.data.valuation != null
                          ? `${money(row.data.valuation)} / milheiro`
                          : 'Milheiro sem avaliação'}{' '}
                        · {timestamp(row.updated_at)}
                      </small>
                    </div>
                    <div className="row family-actions">
                      <button
                        className="icon"
                        onClick={() => setEdit(row)}
                        aria-label={`Editar lote de ${num(row.data.points)} pontos em ${program}`}
                      >
                        <Pencil size={18} />
                      </button>
                      <button
                        className="icon"
                        onClick={() => setDeleteRow(row)}
                        aria-label={`Excluir lote de ${num(row.data.points)} pontos em ${program}`}
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </article>
          )
        })}
      </div>
      <CreditTracking />
      {edit && <WalletForm row={edit === 'new' ? undefined : edit} close={() => setEdit(undefined)} />}
      {deleteRow && (
        <Modal title="Excluir lote?" close={() => setDeleteRow(undefined)}>
          <div className="stack">
            <p>
              {num(deleteRow.data.points)} pontos de {deleteRow.data.program} serão retirados da
              carteira.
            </p>
            <div className="row">
              <button className="btn outline" onClick={() => setDeleteRow(undefined)}>
                Cancelar
              </button>
              <button
                className="btn family-danger"
                disabled={deleting}
                onClick={async () => {
                  setDeleting(true)
                  await remove(deleteRow.id)
                  setDeleting(false)
                  setDeleteRow(undefined)
                }}
              >
                {deleting ? 'Excluindo…' : 'Excluir lote'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </section>
  )
}
