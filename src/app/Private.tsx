import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { ArrowRight, LockKeyhole } from 'lucide-react'
import {
  acceptInvite,
  cloud,
  deleteRecord,
  fetchAccess,
  listFamilyMembers,
  listOfferVersions,
  listRecords,
  markNoticeRead,
  saveRecord,
  signInWithGoogle,
  signOut,
} from '../lib/cloud'
import type { Offer, RecordRow } from '../domain/model'
import { Store, type Adapter, type Session } from './store'
import { Field } from './ui'

const App = lazy(() => import('./App').then(({ App }) => ({ default: App })))

type AccessState =
  { screen: 'loading' | 'login' | 'invite' | 'error' } | { screen: 'app'; session: Session }

function createAdapter(userId: string): Adapter {
  return {
    list: async () => (await listRecords()) as RecordRow[],
    save: async (row, isNew) => {
      if (row.kind === 'notice') {
        if (isNew || !row.data.readAt) throw new Error('Somente a leitura do aviso pode ser alterada.')
        await markNoticeRead(row.id)
        return row.id
      }
      const saved = await saveRecord({
        id: isNew ? undefined : row.id,
        kind: row.kind,
        data: row.data,
        trip_id: row.trip_id,
      })
      return saved.id
    },
    remove: deleteRecord,
    async versions(id) {
      const versions = await listOfferVersions<Offer>(id)
      return versions.slice(1).map((version) => ({
        id: `${version.record_id}:${version.version}`,
        owner_id: userId,
        kind: 'offer',
        updated_at: version.captured_at,
        trip_id: null,
        data: version.data,
      }))
    },
  }
}

function ConnectedPrivate({ db }: { db: SupabaseClient }) {
  const [state, setState] = useState<AccessState>({ screen: 'loading' })
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const generation = useRef(0)
  const identity = useRef<string | null | undefined>(undefined)

  const refresh = useCallback(async () => {
    const current = ++generation.current
    function show(next: AccessState) {
      if (current === generation.current) setState(next)
    }
    try {
      const {
        data: { session },
        error,
      } = await db.auth.getSession()
      if (error) throw error
      if (!session) {
        show({ screen: 'login' })
        return
      }
      const access = await fetchAccess()
      if (!access) {
        show({ screen: 'invite' })
        return
      }
      const members = await listFamilyMembers()
      if (!members.some((member) => member.userId === access.userId)) {
        show({ screen: 'invite' })
        return
      }
      if (current === generation.current) setNotice('')
      show({ screen: 'app', session: { ...access, members } })
    } catch {
      if (current !== generation.current) return
      setState((previous) =>
        previous.screen === 'app' && identity.current === previous.session.userId
          ? previous
          : { screen: 'error' },
      )
      setNotice('Falha ao atualizar o acesso. Confira a conexão antes de salvar.')
    }
  }, [db])

  useEffect(() => {
    let deferred: ReturnType<typeof setTimeout> | undefined
    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((_event, session) => {
      const user = session?.user.id ?? null
      if (user !== identity.current) {
        generation.current += 1
        identity.current = user
        setState({ screen: user ? 'loading' : 'login' })
        setNotice('')
        setBusy(false)
      }
      // O callback do Supabase retorna antes de consultar sessão ou PostgREST.
      clearTimeout(deferred)
      deferred = setTimeout(() => {
        void refresh()
      }, 0)
    })
    const whenVisible = () => {
      if (!document.hidden) void refresh()
    }
    const timer = setInterval(whenVisible, 30_000)
    document.addEventListener('visibilitychange', whenVisible)
    window.addEventListener('focus', whenVisible)
    return () => {
      generation.current += 1
      clearTimeout(deferred)
      clearInterval(timer)
      subscription.unsubscribe()
      document.removeEventListener('visibilitychange', whenVisible)
      window.removeEventListener('focus', whenVisible)
    }
  }, [db, refresh])

  const userId = state.screen === 'app' ? state.session.userId : ''
  const adapter = useMemo(() => createAdapter(userId), [userId])
  if (state.screen === 'app') {
    return (
      <>
        {notice && (
          <p role="status" className="wrap warn">
            {notice}
          </p>
        )}
        <Store key={state.session.userId} adapter={adapter} session={state.session}>
          <Suspense fallback={<p role="status">Carregando viagens…</p>}>
            <App />
          </Suspense>
        </Store>
      </>
    )
  }

  async function enter() {
    setBusy(true)
    setNotice('')
    try {
      await signInWithGoogle()
    } catch {
      setNotice('Não foi possível abrir a autenticação do Google. Tente novamente.')
      setBusy(false)
    }
  }

  async function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const token = String(new FormData(event.currentTarget).get('token') ?? '')
    setBusy(true)
    setNotice('')
    try {
      await acceptInvite(token)
      await refresh()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Não foi possível usar o convite.')
    } finally {
      setBusy(false)
    }
  }

  async function exit() {
    setNotice('')
    setBusy(true)
    try {
      await signOut()
    } catch {
      setNotice('Não foi possível sair. Confira a conexão e tente novamente.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="access-page">
      <section className="panel stack" aria-labelledby="private-title">
        <div className="brand">
          <img src="/icon.svg" width="34" height="34" alt="" />
          avoa
        </div>
        <LockKeyhole size={24} aria-hidden="true" />
        <h1 id="private-title">Acesso da família</h1>
        {state.screen === 'loading' && <p role="status">Verificando seu acesso…</p>}
        {state.screen === 'login' && (
          <>
            <p>Entre com a conta Google vinculada à sua família ou ao e-mail do convite.</p>
            <div>
              <button className="btn" type="button" onClick={enter} disabled={busy}>
                {busy ? 'Abrindo Google…' : 'Entrar com Google'}{' '}
                <ArrowRight size={17} aria-hidden="true" />
              </button>
            </div>
          </>
        )}
        {state.screen === 'invite' && (
          <>
            <p>
              Esta conta precisa de um convite. Cole o código recebido de quem administra a sua família.
            </p>
            <form className="stack" onSubmit={join}>
              <Field
                label="Código do convite"
                name="token"
                required
                maxLength={72}
                autoComplete="off"
                spellCheck={false}
              />
              <div>
                <button className="btn" type="submit" disabled={busy}>
                  {busy ? 'Verificando…' : 'Aceitar convite'}
                </button>
              </div>
            </form>
          </>
        )}
        {state.screen === 'error' && (
          <>
            <p>Não foi possível verificar seu acesso.</p>
            <div>
              <button
                className="btn"
                type="button"
                onClick={() => {
                  void refresh()
                }}
              >
                Tentar novamente
              </button>
            </div>
          </>
        )}
        {notice && <p role="alert">{notice}</p>}
        {(state.screen === 'invite' || state.screen === 'error') && (
          <div>
            <button className="btn outline" type="button" onClick={exit} disabled={busy}>
              Sair
            </button>
          </div>
        )}
      </section>
    </main>
  )
}

export function Private() {
  return cloud ? (
    <ConnectedPrivate db={cloud} />
  ) : (
    <main className="access-page">
      <section className="panel stack">
        <div className="brand">
          <img src="/icon.svg" width="34" height="34" alt="" />
          avoa
        </div>
        <LockKeyhole size={24} aria-hidden="true" />
        <h1>Acesso da família</h1>
        <p>A conexão com a área privada ainda precisa ser configurada.</p>
      </section>
    </main>
  )
}
