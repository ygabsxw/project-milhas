import { XMLParser } from 'fast-xml-parser'
import { dbRows, importItem, requireDb, sourceKeyPattern, uuidPattern, type AdminDb, type MonitorRuntime } from '../_shared/monitor-db.ts'
import { safeText, type SourcePolicy } from '../_shared/monitor-import.ts'
import { readBody, sha256 } from '../_shared/monitor-security.ts'

type Feed = SourcePolicy & { authorizedFamilyRecipients?: string[]; id: string; ownerId: string; url: string; approved: boolean; intervalMinutes?: number }
type Lease = { lease: number; etag: string | null; last_modified: string | null }

const trustedHosts = new Set([
  'melhoresdestinos.com.br', 'www.melhoresdestinos.com.br', 'passageirodeprimeira.com', 'www.passageirodeprimeira.com',
  'livelo.com.br', 'www.livelo.com.br', 'esfera.com.vc', 'www.esfera.com.vc',
  'smiles.com.br', 'www.smiles.com.br', 'latampass.latam.com', 'voeazul.com.br', 'www.voeazul.com.br',
  'pontospravoar.com', 'www.pontospravoar.com',
])
const maxFeedBytes = 512_000
const publishedFeeds = new Set(['https://feeds.feedburner.com/passagens-aereas'])
const promotionCategories = new Set([
  'promocoes',
  'alertas do pp',
  'compra de pontos',
  'compre e pontue',
])

function config(env: MonitorRuntime['env']): Feed[] {
  const feeds = JSON.parse(env('MONITOR_FEEDS') || '[]') as Feed[]
  if (!Array.isArray(feeds) || feeds.length > 8) return []
  return feeds.filter((feed) => {
    try {
      const url = new URL(feed.url)
      return feed.approved === true && uuidPattern.test(feed.ownerId) && sourceKeyPattern.test(feed.id) &&
        feed.name.length > 0 && feed.name.length <= 100 && url.protocol === 'https:' &&
        (trustedHosts.has(url.hostname) || publishedFeeds.has(url.href)) && !url.port && !url.username && !url.password && !url.hash
    } catch { return false }
  })
}

type Entry = {
  id?: unknown; guid?: unknown; title?: unknown; link?: unknown; description?: unknown; summary?: unknown
  pubDate?: unknown; updated?: unknown; published?: unknown; category?: unknown
}

function textValue(value: unknown): string {
  if (typeof value === 'string') return value
  if (value && typeof value === 'object' && '#text' in value && typeof value['#text'] === 'string') return value['#text']
  return ''
}

export function feedEvidence(raw: string) {
  const normalized = raw.slice(0, 10000).split(/<p>\s*O post\s+<a\b/i)[0].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  const route = normalized.match(/\b(?:entre|de)\s+[^().]{1,55}\(([A-Z]{3})\)\s+(?:e|para|a)\s+[^().]{1,55}\(([A-Z]{3})\)/)
  const facts = [
    /(?:a partir de )?\b\d[\d.,]*\s*(?:mil\s+)?(?:milhas|pontos)\b(?:\s+por (?:real|d[oó]lar))?(?:\s+(?:LATAM Pass|Smiles|Azul Fidelidade))?(?:\s*\+\s*taxas)?/gi,
    /(?:a partir de )?R\$\s*\d[\d.,]*(?: por pessoa| total| por trecho)?/gi,
    /(?:válid[ao] até|validad[e]\s*:|termina em|expira em|encerra em)\s*\d{2}\/\d{2}\/\d{4}(?:\s+às\s+\d{2}[h:]\d{2})?/gi,
    /\b(?:de )?[A-Z]{3}\s*(?:→|–|->|\spara\s)\s*[A-Z]{3}\b/g,
    /(?:até )?\d{1,3}%\s+de bônus/gi,
  ]
  return safeText([...(route ? [`Rota: ${route[1]} → ${route[2]}`] : []), ...facts.flatMap((pattern) => Array.from(normalized.matchAll(pattern), (item) => item[0]).slice(0, 2))].join(' • '), 260)
}

function normalizedLabel(value: unknown) {
  return textValue(value).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
}

function isPromotion(entry: Entry) {
  const categories = (Array.isArray(entry.category) ? entry.category : [entry.category]).map(
    normalizedLabel,
  )
  if (categories.includes('publicidade')) return false
  if (categories.some((value) => promotionCategories.has(value))) return true
  const title = normalizedLabel(entry.title)
  return (
    /\b(?:promocao|oferta de passagens|transferencia bonificada|bonus nas transferencias|milhas por real|pontos por real)\b/.test(
      title,
    ) ||
    (/\b(?:vo[oe]|voos?|passagens?|trechos?)\b/.test(title) &&
      /(?:r\$\s*\d|\d[\d.,]*\s*(?:mil\s+)?(?:milhas|pontos)\b)/.test(title))
  )
}

export function parseRecentPromotions(xml: string, now = Date.now()) {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error('invalid_feed')
  const parser = new XMLParser({
    ignoreAttributes: false,
    processEntities: false,
    parseTagValue: false,
    removeNSPrefix: true,
  })
  const parsed = parser.parse(xml)
  const result = parsed.rss?.channel?.item ?? parsed.feed?.entry
  if (!parsed.rss?.channel && !parsed.feed) throw new Error('invalid_feed')
  const entries: Entry[] = Array.isArray(result) ? result : result ? [result] : []
  return entries
    .slice(0, 60)
    .flatMap((entry) => {
      const published = Date.parse(
        textValue(entry.pubDate) || textValue(entry.published) || textValue(entry.updated),
      )
      if (!(published > now - 7 * 86_400_000 && published <= now) || !isPromotion(entry)) return []
      return [{ entry, receivedAt: new Date(published).toISOString() }]
    })
    .slice(0, 16)
}

function linkOf(entry: Entry): string {
  const links = Array.isArray(entry.link) ? entry.link : [entry.link]
  for (const link of links) {
    if (typeof link === 'string' && link.startsWith('https://')) return link
    if (link && typeof link === 'object' && typeof link['@_href'] === 'string' &&
        (!link['@_rel'] || link['@_rel'] === 'alternate')) return link['@_href']
  }
  return ''
}

async function collect(db: AdminDb, policy: Feed) {
  const sourceKey = 'feed:' + policy.id
  const [state] = dbRows<Lease>(await db.rpc('monitor_claim_feed', {
    member_id: policy.ownerId, source_id: sourceKey, provider_name: policy.name,
  }))
  if (!state) return
  let failure: string | null = null
  let nextDelay = Math.max(30, Math.min(1440, Number.isFinite(policy.intervalMinutes) ? policy.intervalMinutes! : 60)) * 60
  let etag = state.etag
  let lastModified = state.last_modified
  let duplicates = 0
  try {
    const headers = new Headers({ Accept: 'application/rss+xml, application/atom+xml, text/xml, application/xml' })
    if (etag) headers.set('If-None-Match', etag)
    if (lastModified) headers.set('If-Modified-Since', lastModified)
    const response = await fetch(policy.url, { headers, redirect: 'error', signal: AbortSignal.timeout(7_000) })
    if (response.status !== 304) {
      if (!response.ok) {
        const raw = response.headers.get('retry-after')
        const seconds = raw && /^\d+$/.test(raw) ? Number(raw) : (Date.parse(raw || '') - Date.now()) / 1000
        if (Number.isFinite(seconds)) nextDelay = Math.max(nextDelay, Math.min(7 * 86400, seconds))
        throw new Error(response.status === 429 ? 'rate_limit' : 'feed_unavailable')
      }
      const entries = parseRecentPromotions(await readBody(response, maxFeedBytes))
      const allowed = policy.authorizedFamilyRecipients
      const recipients = Array.isArray(allowed) && allowed.length && allowed.length <= 12 &&
        allowed.every(id => typeof id === 'string' && uuidPattern.test(id))
        ? dbRows<{user_id:string}>(await db.rpc('public_feed_recipients', {
          source_owner: policy.ownerId, recipients: allowed,
        })) : []
      const owners = [policy.ownerId, ...recipients.map(r => r.user_id)]
      for (const { entry, receivedAt } of entries) {
        const title = textValue(entry.title)
        const url = linkOf(entry)
        const externalId = await sha256(textValue(entry.id) || textValue(entry.guid) || url || title)
        const statuses = await Promise.all(owners.map(owner => importItem(db, owner, sourceKey, {
          externalId, url, title, evidence: feedEvidence(textValue(entry.summary) || textValue(entry.description)),
          receivedAt,
        }, policy)))
        if (statuses[0] === 'duplicate') duplicates++
      }
      etag = response.headers.get('etag')?.slice(0, 200) ?? null
      lastModified = response.headers.get('last-modified')?.slice(0, 80) ?? null
    }
  } catch (error) {
    const code = error instanceof Error ? error.message : ''
    failure = ['rate_limit', 'feed_unavailable', 'invalid_feed', 'database_error', 'invalid_body'].includes(code)
      ? code
      : error instanceof Error && ['TimeoutError', 'AbortError'].includes(error.name)
        ? 'feed_timeout'
        : 'collection_failed'
    nextDelay = Math.max(nextDelay, 2 * 3600) + Math.floor(Math.random() * 300)
  }
  requireDb(await db.from('monitor_source_state').update({
    last_error: failure,
    next_run_at: new Date(Date.now() + nextDelay * 1000).toISOString(),
    ...(!failure ? {
      last_success_at: new Date().toISOString(), etag, last_modified: lastModified, duplicate_count: duplicates,
    } : {}),
  }).eq('owner_id', policy.ownerId).eq('source_key', sourceKey).eq('lease', state.lease))
}

export async function collectFeeds(db: AdminDb, env: MonitorRuntime['env']) {
  await Promise.allSettled(config(env).map((feed) => collect(db, feed)))
}
