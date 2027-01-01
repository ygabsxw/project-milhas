import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export const cloud: SupabaseClient | null =
  import.meta.env.VITE_APP_MODE !== 'demo' && url && key
    ? createClient(url, key, { auth: { flowType: 'pkce' } })
    : null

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
  if (!cloud) throw new Error('Conexão com o Supabase indisponível.')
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

  const { data, error } = await db
    .from('family_members')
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
  const { data, error } = await client()
    .from('family_members')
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
  const db = client()
  const records: CloudRecord<unknown>[] = []
  let cursor: string | undefined
  for (;;) {
    let query = db.from('records').select(recordFields).order('id').limit(pageSize)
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
  const db = client()
  const query = record.id
    ? db.from('records').update({ data: record.data }).eq('id', record.id).eq('kind', record.kind)
    : db
        .from('records')
        .insert({ kind: record.kind, data: record.data, trip_id: record.trip_id ?? null })
  const { data, error } = await query.select(recordFields).single<CloudRecord<T>>()
  if (error) throw new Error(error.message)
  return data
}

export async function deleteRecord(id: string) {
  const { data, error } = await client().from('records').delete().eq('id', id).select('id').maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) throw new Error('O registro não está mais disponível.')
}

export async function markNoticeRead(id: string) {
  const { data, error } = await client().rpc('mark_notice_read', { notice_id: id })
  if (error) throw new Error(error.message)
  if (data !== true) throw new Error('A notificação não está mais disponível.')
}

export async function listOfferVersions<T = unknown>(id: string): Promise<OfferVersion<T>[]> {
  const { data, error } = await client()
    .from('offer_versions')
    .select('record_id,version,captured_at,data')
    .eq('record_id', id)
    .order('version', { ascending: false })
    .limit(100)
    .returns<OfferVersion<T>[]>()
  if (error) throw new Error(error.message)
  return data
}
