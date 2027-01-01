import { createClient, FunctionsHttpError } from '@supabase/supabase-js'
import { createClient as createNeonClient } from '@neon/neon-js/supabase'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

const neonAuth = import.meta.env.VITE_NEON_AUTH_URL
const neonData = import.meta.env.VITE_NEON_DATA_API_URL
const neonFunctions = import.meta.env.VITE_NEON_FUNCTIONS_URL
const privateMode = import.meta.env.VITE_APP_MODE !== 'demo'

const neon =
  privateMode && neonAuth && neonData
    ? createNeonClient({ auth: { url: neonAuth }, dataApi: { url: neonData } })
    : null
const supabase =
  privateMode && url && key ? createClient(url, key, { auth: { flowType: 'pkce' } }) : null

export const usesNeon = neon !== null
export const cloud = neon ?? supabase

export function watchCloudSession(onChange: (userId: string | null) => void) {
  const callback = (_event: string, session: { user: { id: string } } | null) =>
    onChange(session?.user.id ?? null)
  const provider = neon
    ? neon.auth.onAuthStateChange(callback)
    : supabase?.auth.onAuthStateChange(callback)
  return () => provider?.data.subscription.unsubscribe()
}

type AppTable = 'family_members' | 'records' | 'offer_versions'
function table(name: AppTable): ReturnType<NonNullable<typeof supabase>['from']> {
  // O adaptador Neon implementa as mesmas operações PostgREST usadas nestas tabelas.
  if (neon) return neon.from(name) as unknown as ReturnType<NonNullable<typeof supabase>['from']>
  if (supabase) return supabase.from(name)
  throw new Error('Conexão com o banco indisponível.')
}

export async function invokeCloud<T>(name: 'monitor' | 'search', body: object) {
  if (neon) {
    if (!neonFunctions) throw new Error('Funções remotas ainda não configuradas.')
    const token = await neon.auth.getJWTToken(false)
    if (!token) throw new Error('Entre novamente para continuar.')
    const response = await fetch(new URL(name, neonFunctions.replace(/\/?$/, '/')), {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    return response.ok
      ? { data: (await response.json()) as T, error: null }
      : { data: null, error: new FunctionsHttpError(response) }
  }
  if (!supabase) throw new Error('Conexão remota indisponível.')
  return supabase.functions.invoke<T>(name, { body })
}

export type CloudRecordKind =
  'profile' | 'wallet' | 'offer' | 'alert' | 'trip' | 'pick' | 'note' | 'notice' | 'tracking' | 'search'

export type CloudRecord<T = unknown> = {
  id: string
  owner_id: string
  kind: CloudRecordKind
  data: T
  trip_id: string | null
  updated_at: string
}

export type CloudAccess = {
  userId: string
  familyId: string
  role: 'admin' | 'member'
  displayName: string
}

export type OfferVersion<T = unknown> = {
  record_id: string
  version: number
  captured_at: string
  data: T
}

type Membership = {
  user_id: string
  family_id: string
  role: CloudAccess['role']
  display_name: string
}

const membershipFields = 'user_id,family_id,role,display_name'
const recordFields = 'id,owner_id,kind,data,trip_id,updated_at'
const pageSize = 200

function client() {
  if (!cloud) throw new Error('Conexão com o banco indisponível.')
  return cloud
}

function accessFrom(row: Membership): CloudAccess {
  return {
    userId: row.user_id,
    familyId: row.family_id,
    role: row.role,
    displayName: row.display_name,
  }
}

export async function fetchAccess(): Promise<CloudAccess | null> {
  const db = client()
  const {
    data: { session },
    error: sessionError,
  } = await db.auth.getSession()
  if (sessionError) throw new Error(sessionError.message)
  if (!session) return null

  const { data, error } = await table('family_members')
    .select(membershipFields)
    .eq('user_id', session.user.id)
    .maybeSingle<Membership>()
  if (error) throw new Error(error.message)
  return data ? accessFrom(data) : null
}

export async function signInWithGoogle() {
  const { error } = await client().auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: new URL('/', window.location.origin).toString() },
  })
  if (error) throw new Error(error.message)
}

export async function signOut() {
  const { error } = await client().auth.signOut({ scope: 'local' })
  if (error) throw new Error(error.message)
}

export async function listFamilyMembers(): Promise<CloudAccess[]> {
  const { data, error } = await table('family_members')
    .select(membershipFields)
    .order('display_name')
    .returns<Membership[]>()
  if (error) throw new Error(error.message)
  return data.map(accessFrom)
}

export async function createInvite(email: string): Promise<string> {
  const { data, error } = await client().rpc('create_invite', { invited_email: email })
  if (error) throw new Error(error.message)
  if (typeof data !== 'string') throw new Error('O convite não foi criado.')
  return data
}

export async function acceptInvite(token: string) {
  const { data, error } = await client().rpc('accept_invite', { invite_token: token.trim() })
  if (error) throw new Error(error.message)
  if (data !== true) throw new Error('O convite é inválido, expirou ou foi emitido para outra conta.')
}

export async function revokeMember(userId: string) {
  const { data, error } = await client().rpc('revoke_member', { member_id: userId })
  if (error) throw new Error(error.message)
  if (data !== true) throw new Error('O acesso não pôde ser revogado.')
}

export async function listRecords(): Promise<CloudRecord<unknown>[]> {
  const records: CloudRecord<unknown>[] = []
  let cursor: string | undefined
  for (;;) {
    let query = table('records').select(recordFields).order('id').limit(pageSize)
    if (cursor) query = query.gt('id', cursor)
    const { data, error } = await query.returns<CloudRecord<unknown>[]>()
    if (error) throw new Error(error.message)
    records.push(...data)
    if (data.length < pageSize) return records
    cursor = data.at(-1)?.id
  }
}

export async function saveRecord<T>(record: {
  id?: string
  kind: CloudRecordKind
  data: T
  trip_id?: string | null
}): Promise<CloudRecord<T>> {
  const query = record.id
    ? table('records').update({ data: record.data }).eq('id', record.id).eq('kind', record.kind)
    : table('records').insert({ kind: record.kind, data: record.data, trip_id: record.trip_id ?? null })
  const { data, error } = await query.select(recordFields).single<CloudRecord<T>>()
  if (error) throw new Error(error.message)
  return data
}

export async function deleteRecord(id: string) {
  const { data, error } = await table('records').delete().eq('id', id).select('id').maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) throw new Error('O registro não está mais disponível.')
}

export async function markNoticeRead(id: string) {
  const { data, error } = await client().rpc('mark_notice_read', { notice_id: id })
  if (error) throw new Error(error.message)
  if (data !== true) throw new Error('A notificação não está mais disponível.')
}

export async function listOfferVersions<T = unknown>(id: string): Promise<OfferVersion<T>[]> {
  const { data, error } = await table('offer_versions')
    .select('record_id,version,captured_at,data')
    .eq('record_id', id)
    .order('version', { ascending: false })
    .limit(100)
    .returns<OfferVersion<T>[]>()
  if (error) throw new Error(error.message)
  return data
}
