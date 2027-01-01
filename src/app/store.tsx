import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react'
import { emptyProfile, type Data, type Row, type RecordRow, type Tracking } from '../domain/model'

export const demo =
  import.meta.env.DEV &&
  !import.meta.env.VITE_SUPABASE_URL &&
  !import.meta.env.VITE_NEON_AUTH_URL &&
  import.meta.env.VITE_APP_MODE !== 'production'
export type Session = {
  userId: string
  role: string
  displayName: string
  email?: string
  members: { userId: string; displayName: string }[]
}
export type Adapter = {
  list: () => Promise<RecordRow[]>
  save: (row: RecordRow, isNew: boolean) => Promise<string>
  remove: (id: string) => Promise<void>
  versions: (id: string) => Promise<Row<'offer'>[]>
}
type State = {
  session: Session
  flightSearchIntent: RefObject<string | null>
  rows: <K extends keyof Data>(kind: K) => Row<K>[]
  save: <K extends keyof Data>(kind: K, data: Data[K], id?: string, tripId?: string) => Promise<string>
  remove: (id: string) => Promise<void>
  track: (id: string, changes: Partial<Tracking>) => Promise<string>
  tracking: (id: string) => Tracking | undefined
  profile: Data['profile']
  refresh: () => Promise<void>
  versions: Adapter['versions']
  msg: string
  flash: (text: string) => void
}
const Context = createContext<State | null>(null)
export const useApp = () => useContext(Context)!
export function Store({
  adapter,
  session,
  children,
}: {
  adapter: Adapter
  session: Session
  children: ReactNode
}) {
  const [all, setAll] = useState<RecordRow[]>()
  const [failed, fail] = useState(false)
  const [msg, flash] = useState('')
  const epoch = useRef(0)
  const flightSearchIntent = useRef<string | null>(null)
  async function refresh() {
    const rev = ++epoch.current
    try {
      const next = await adapter.list()
      if (rev === epoch.current) {
        setAll([...next].sort((a, b) => b.updated_at.localeCompare(a.updated_at)))
        fail(false)
      }
    } catch {
      if (rev !== epoch.current) return
      flash('Não foi possível atualizar os dados. Confira a conexão e o acesso.')
      fail(true)
      // Preserva formulários abertos. Private controla o acesso por sessão.
    }
  }
  useEffect(() => {
    void refresh()
    const timer = setInterval(() => {
      if (!document.hidden) void refresh()
    }, 60000)
    return () => clearInterval(timer)
  }, [adapter])
  useEffect(() => {
    if (msg) {
      const t = setTimeout(() => flash(''), 4600)
      return () => clearTimeout(t)
    }
  }, [msg])
  function rows<K extends keyof Data>(kind: K) {
    return all!.filter((r) => r.kind === kind) as Row<K>[]
  }
  async function save<K extends keyof Data>(kind: K, data: Data[K], id?: string, tripId?: string) {
    try {
      const key = await adapter.save(
        {
          kind,
          data,
          id: id ?? crypto.randomUUID(),
          trip_id: tripId ?? null,
          updated_at: new Date().toISOString(),
          owner_id: session.userId,
        } as RecordRow,
        !id,
      )
      await refresh()
      return key
    } catch {
      flash('Não foi possível salvar. Confira os campos e sua permissão.')
      return ''
    }
  }
  async function remove(id: string) {
    try {
      await adapter.remove(id)
      await refresh()
    } catch {
      flash('Não foi possível excluir este item.')
    }
  }
  function trackingRow(id: string) {
    return rows('tracking').find((r) => r.data.offerId === id)
  }
  async function track(id: string, changes: Partial<Tracking>) {
    const r = trackingRow(id)
    return save('tracking', { offerId: id, ...r?.data, ...changes }, r?.id)
  }
  if (!all)
    return (
      <main className="wrap page" role="status">
        {failed ? 'Não foi possível carregar os dados.' : 'Carregando viagens…'}{' '}
        {failed && <button onClick={refresh}>Tentar novamente</button>}
      </main>
    )
  return (
    <Context.Provider
      value={{
        rows,
        session,
        flightSearchIntent,
        save,
        remove,
        refresh,
        track,
        tracking: (id) => trackingRow(id)?.data,
        profile: { ...emptyProfile, ...rows('profile')[0]?.data },
        versions: adapter.versions,
        msg,
        flash,
      }}
    >
      {children}
      {msg && (
        <div className="toast" role="status">
          {msg}
        </div>
      )}
    </Context.Provider>
  )
}
