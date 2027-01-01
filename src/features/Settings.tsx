import { useState, useEffect } from 'react'
import { ArrowRight, LockKeyhole, LogOut, UsersRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { demo, useApp } from '../app/store'
import { Field, Section, entries } from '../app/ui'
import { timestamp } from '../domain/model'
import { createInvite, revokeMember, signOut } from '../lib/cloud'
import { searchFlightStatus, type FlightHealth } from '../lib/flights'
import {
  pauseFeed,
  dismissMonitorEvent,
  getMonitoringStatus,
  retryMonitorEvent,
  type MonitoringStatus,
} from '../lib/monitor'
export function Settings() {
  const { profile, session, flash } = useApp()
  const admin = session.role === 'admin'
  const [token, set] = useState('')
  const [busy, lock] = useState(false)
  return (
    <div className="wrap page stack">
      <div className="between">
        <h1>Configurações</h1>
        {!demo && (
          <button
            className="btn outline"
            onClick={() => void signOut().catch(() => flash('Não foi possível sair.'))}
          >
            <LogOut size={17} /> Sair
          </button>
        )}
      </div>
      <div className="detail">
        <section>
          <div className="panel stack">
            <h2>{profile.name || session.displayName}</h2>
            <Link className="line" to="/familia/perfil">
              <UsersRound />
              <span>Meu perfil e preferências</span>
              <ArrowRight />
            </Link>
            <Link className="line" to="/familia/alertas">
              <span>Alertas e Telegram</span>
              <ArrowRight />
            </Link>
            <Link className="line" to="/promocoes?tab=Salvas">
              <span>Ofertas salvas</span>
              <ArrowRight />
            </Link>
            {admin && (
              <Link className="line" to="/configuracoes/fontes">
                <span>Fontes, fila e limites</span>
                <ArrowRight />
              </Link>
            )}
          </div>
          {demo && (
            <div className="panel stack mt-5">
              <h3>Demonstração local</h3>
              <p>
                Os exemplos e suas alterações ficam apenas neste navegador. Evite incluir dados pessoais.
                Nenhuma mensagem será enviada.
              </p>
              <button
                className="btn outline"
                onClick={() => {
                  if (confirm('Apagar alterações locais e recriar os exemplos?')) {
                    localStorage.removeItem('avoa.demo.v1')
                    location.assign('/')
                  }
                }}
              >
                Restaurar demonstração
              </button>
            </div>
          )}
        </section>
        <section className="stack">
          <h2>Acesso da família</h2>
          <p className="hint">
            <LockKeyhole size={18} />
            Carteiras são individuais. Cada viagem só aparece para os participantes selecionados.
          </p>
          {demo ? (
            <p>Convites e login com Google ficam disponíveis com o acesso privado configurado.</p>
          ) : (
            <>
              {session.members.map((m) => (
                <div className="line" key={m.userId}>
                  <span>{m.displayName}</span>
                  {session.userId === m.userId
                    ? 'Você'
                    : admin && (
                        <button
                          className="more"
                          onClick={async () => {
                            if (!confirm('Revogar o acesso de ' + m.displayName + '?')) return
                            try {
                              await revokeMember(m.userId)
                              location.reload()
                            } catch {
                              flash('Não foi possível revogar o acesso.')
                            }
                          }}
                        >
                          Revogar acesso
                        </button>
                      )}
                </div>
              ))}
              {admin && (
                <form
                  className="stack"
                  onSubmit={async (e) => {
                    e.preventDefault()
                    lock(true)
                    set('')
                    try {
                      set(await createInvite(entries(e.currentTarget)('email')))
                    } catch {
                      flash('Não foi possível criar o convite. Confira o e-mail e a permissão.')
                    } finally {
                      lock(false)
                    }
                  }}
                >
                  <Field label="E-mail Google do familiar" type="email" name="email" required />
                  <button disabled={busy} className="btn">
                    Gerar convite
                  </button>
                  {token && (
                    <div className="panel stack">
                      <p>
                        Compartilhe o código em privado. A pessoa deve entrar com esse e-mail e colar o
                        código. O site não envia e-mails.
                      </p>
                      <code>{token}</code>
                      <button className="more" type="button" onClick={() => set('')}>
                        Ocultar código
                      </button>
                    </div>
                  )}
                </form>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  )
}
export function Sources() {
  const { session, rows, flash } = useApp()
  const [status, set] = useState<MonitoringStatus>()
  const [flight, health] = useState<FlightHealth>()
  const [loading, load] = useState(false)
  const admin = session.role === 'admin'
  async function check() {
    if (!admin || demo) return
    load(true)
    const [f, m] = await Promise.all([
      searchFlightStatus(),
      getMonitoringStatus().catch(() => undefined),
    ])
    health(f)
    set(m)
    load(false)
  }
  useEffect(() => {
    void check()
  }, [])
  if (!admin) return <div className="wrap page">Área restrita à administração.</div>
  return (
    <div className="wrap page stack">
      <div className="between">
        <h1>Fontes e limites</h1>
        {!demo && (
          <button className="btn outline" disabled={loading} onClick={check}>
            {loading ? 'Atualizando…' : 'Atualizar'}
          </button>
        )}
      </div>
      <p>As conexões externas exigem configuração no servidor. Não há compra automática de créditos.</p>
      <div className="detail">
        <div className="stack">
          <div className="panel stack">
            <h2>Passagens em reais</h2>
            <p>
              SerpApi ·{' '}
              {loading
                ? 'Consultando estado'
                : flight?.configured
                  ? 'Configurada'
                  : demo
                    ? 'Desativada na demonstração'
                    : 'Sem conexão confirmada'}
            </p>
            {flight?.configured && (
              <>
                <b>
                  {flight.monthlyUsed ?? '—'} de {flight.monthlyCap ?? '—'} consultas no ciclo
                </b>
                <small>
                  Renovação em {timestamp(flight.renewsAt)} · Última tentativa em{' '}
                  {timestamp(flight.lastAttemptAt)}
                </small>
              </>
            )}
            <h3>Resgates em milhas</h3>
            <p>Pesquisa externa, importação de avisos e registro manual. Sem consulta direta.</p>
            <Link className="more" to="/buscar">
              Buscar passagens <ArrowRight size={16} />
            </Link>
          </div>
          <Link className="line" to="/promocoes?tab=Revisar">
            Revisar ofertas ({rows('offer').filter((r) => r.data.review).length})<ArrowRight size={16} />
          </Link>
        </div>
        <section>
          <h2>Monitoramento</h2>
          {status ? (
            <>
              <p>Telegram {status.telegram.configured ? 'configurado' : 'desconectado'}</p>
              {!status.sources.length && <p>Nenhuma coleta registrada.</p>}
              {status.sources.map((s) => (
                <div key={s.source_key} className="line">
                  <span>
                    <b>{s.name}</b>
                    <small>
                      Última coleta em {timestamp(s.last_run_at)} · Sucesso em{' '}
                      {timestamp(s.last_success_at ?? undefined)}
                    </small>
                    {s.source_key.startsWith('feed:') && (
                      <>
                        <small>
                          {s.paused
                            ? 'Coletas pausadas'
                            : 'Próxima coleta a partir de ' + timestamp(s.next_run_at)}
                        </small>
                        <button
                          className="more"
                          onClick={async () => {
                            try {
                              await pauseFeed(s.source_key, !s.paused)
                              await check()
                            } catch {
                              flash('Não foi possível alterar esta fonte.')
                            }
                          }}
                        >
                          {s.paused ? 'Retomar feed' : 'Pausar feed'}
                        </button>
                      </>
                    )}
                    {s.last_error && <small className="warn">{s.last_error}</small>}
                  </span>
                </div>
              ))}
              <Section title="Fila de entregas" />
              <p>
                {status.queue.pending} pendentes · {status.queue.sent} enviadas · {status.queue.failed}{' '}
                falhas
              </p>
              {status.failedJobs.map((job) => (
                <div className="row" key={job.id}>
                  {job.kind === 'matching' ? 'Seleção de avisos' : 'Telegram'} ·{' '}
                  {timestamp(job.updatedAt)}
                  {[retryMonitorEvent, dismissMonitorEvent].map((fn, i) => (
                    <button
                      className="more"
                      key={i}
                      onClick={async () => {
                        if (i && !confirm('Descartar esta tentativa?')) return
                        try {
                          await fn(job.id, job.kind)
                          await check()
                        } catch {
                          flash('Não foi possível atualizar este evento.')
                        }
                      }}
                    >
                      {i ? 'Descartar' : 'Tentar novamente'}
                    </button>
                  ))}
                </div>
              ))}
            </>
          ) : (
            <p>
              {demo
                ? 'A central captura avisos locais. Gmail, feeds e Telegram estão desligados.'
                : loading
                  ? 'Verificando a fila…'
                  : 'Sem conexão com o monitoramento. Confira as funções e os segredos no servidor.'}
            </p>
          )}
        </section>
      </div>
    </div>
  )
}
