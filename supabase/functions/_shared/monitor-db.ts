import { storedKey } from './keys.ts'
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.121.0'
import { canonicalUrl, parseCandidate, type ImportCandidate, type SourcePolicy } from './monitor-import.ts'
import { sha256 } from './monitor-security.ts'

export const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
export const sourceKeyPattern = /^[a-z0-9_-]{1,48}$/
export type AdminDb = SupabaseClient

export function requireDb<T>(result: { data: T; error: unknown }): T {
  if (result.error) throw new Error('database_error')
  return result.data
}

export function dbRows<T>(result: { data: T[] | null; error: unknown }): T[] {
  return requireDb(result) ?? []
}

export function adminDb(): AdminDb {
  const url = Deno.env.get('SUPABASE_URL')
  const key = storedKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !key) throw new Error('not_configured')
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

export async function activeMember(db: AdminDb, ownerId: string): Promise<boolean> {
  return !!requireDb(await db.from('family_members').select('user_id')
    .eq('user_id', ownerId).eq('active', true).maybeSingle())
}

export async function importItem(
  db: AdminDb, ownerId: string, key: string, item: ImportCandidate, policy: SourcePolicy,
): Promise<string> {
  const offer = parseCandidate(item, policy)
  if (!offer.url && item.url) offer.review = true
  const { observedAt, source: _source, ...content } = offer
  const campaignLink = canonicalUrl(item.url, policy.hosts)
  const official = canonicalUrl(policy.officialUrl, policy.hosts)
  const campaignPage = offer.kind !== 'alert' && campaignLink && campaignLink !== official &&
    new URL(campaignLink).pathname.split('/').some((part) => part.length > 3)
  const digest = await sha256(JSON.stringify(content))
  const campaignKey = await sha256(campaignPage ? campaignLink : key + ':' + item.externalId)
  const status = requireDb(await db.rpc('monitor_import', {
    member_id: ownerId,
    source_id: key,
    provider_name: policy.name,
    provider_item: item.externalId,
    content_digest: digest,
    campaign_key: campaignKey,
    item_received_at: observedAt,
    payload: offer,
  }))
  return status
}
