import type { SupabaseClient } from '@supabase/supabase-js'
import { canonicalUrl, parseCandidate, type ImportCandidate, type SourcePolicy } from './monitor-import.ts'
import { sha256 } from './monitor-security.ts'

export const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
export const sourceKeyPattern = /^[a-z0-9_-]{1,48}$/
export type AdminDb = Pick<SupabaseClient, 'from' | 'rpc'>
export type MonitorRuntime = {
  env: (name: string) => string | undefined
  adminDb: () => AdminDb
  authenticate: (token: string) => Promise<string | null>
}

export function requireDb<T>(result: { data: T; error: unknown }): T {
  if (result.error) throw new Error('database_error')
  return result.data
}

export function dbRows<T>(result: { data: T[] | null; error: unknown }): T[] {
  return requireDb(result) ?? []
}

export async function activeMember(db: AdminDb, ownerId: string): Promise<boolean> {
  return !!requireDb(await db.from('family_members').select('user_id')
    .eq('user_id', ownerId).eq('active', true).maybeSingle())
}

export async function importItem(
  db: AdminDb, ownerId: string, key: string, item: ImportCandidate, policy: SourcePolicy,
): Promise<string> {
  const offer = parseCandidate(item, policy, key.startsWith('feed:'))
  if (!offer.url && item.url) offer.review = true
  const { observedAt, source: _source, ...content } = offer
  // Keep the original identity for articles previously keyed by their RSS GUID.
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
