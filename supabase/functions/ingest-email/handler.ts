import { activeMember, importItem, requireDb, sourceKeyPattern, uuidPattern, type MonitorRuntime } from '../_shared/monitor-db.ts'
import { type SourcePolicy } from '../_shared/monitor-import.ts'
import { readBody, sha256, verifyMailSignature } from '../_shared/monitor-security.ts'

type MailSource = SourcePolicy & { id: string; sender: string }
type MailChannel = { ownerId: string; secret: string; sources: MailSource[] }

const respond = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

function getChannel(id: string, env: MonitorRuntime['env']): MailChannel | undefined {
  if (!sourceKeyPattern.test(id)) return
  const channels = JSON.parse(env('MAIL_CHANNELS') || '{}') as Record<string, MailChannel>
  const channel = Object.hasOwn(channels, id) ? channels[id] : undefined
  if (channel && uuidPattern.test(channel.ownerId) && typeof channel.secret === 'string' &&
      Array.isArray(channel.sources) && channel.sources.length > 0 && channel.sources.length <= 30) return channel
}

type MailItem = { id: string; sender: string; subject: string; evidence: string; url?: string; receivedAt: string }

function validItem(value: unknown): value is MailItem {
  if (!value || typeof value !== 'object') return false
  const item = value as MailItem
  return typeof item.id === 'string' && /^[a-z0-9_-]{8,100}$/i.test(item.id) &&
    typeof item.sender === 'string' && item.sender.length < 160 &&
    typeof item.subject === 'string' && item.subject.length <= 160 &&
    typeof item.evidence === 'string' && item.evidence.length <= 320 &&
    (item.url === undefined || (typeof item.url === 'string' && item.url.length <= 600)) &&
    typeof item.receivedAt === 'string' && /Z$/.test(item.receivedAt) &&
    Date.parse(item.receivedAt) <= Date.now() + 300_000
}

export const createHandler = ({ env, adminDb }: MonitorRuntime) => async (request: Request) => {
  if (request.method !== 'POST') return respond({ status: 'method_not_allowed' }, 405)
  if (!env('MAIL_CHANNELS')) return respond({ status: 'not_configured' }, 503)
  try {
    const channelId = request.headers.get('x-milhas-channel') || ''
    const channel = getChannel(channelId, env)
    if (!channel) return respond({ status: 'unauthorized' }, 401)
    let body: string
    try { body = await readBody(request, 27_000) } catch { return respond({ status: 'invalid_body' }, 400) }
    if (!await verifyMailSignature(
      channel.secret, channelId, request.headers.get('x-milhas-time') || '',
      request.headers.get('x-milhas-signature') || '', body,
    )) return respond({ status: 'unauthorized' }, 401)

    let items: unknown
    try { items = JSON.parse(body)?.items } catch { return respond({ status: 'invalid_body' }, 400) }
    if (!Array.isArray(items) || items.length > 8 || !items.every(validItem)) {
      return respond({ status: 'invalid_body' }, 400)
    }
    const db = adminDb()
    if (!await activeMember(db, channel.ownerId)) return respond({ status: 'unauthorized' }, 403)

    const result = []
    const errors = new Set<string>()
    for (const item of items as MailItem[]) {
      const policy = channel.sources.find((source) => source.sender === item.sender.toLowerCase())
      if (!policy || !sourceKeyPattern.test(policy.id)) {
        result.push({ id: item.id, status: 'sender_not_allowed' })
        continue
      }
      const key = 'email:' + channelId + ':' + policy.id
      try {
        const status = await importItem(db, channel.ownerId, key, {
          externalId: await sha256(item.id),
          title: item.subject,
          evidence: item.evidence,
          receivedAt: new Date(item.receivedAt).toISOString(),
          url: item.url,
        }, policy)
        result.push({ id: item.id, status })
      } catch {
        errors.add(policy.id)
        result.push({ id: item.id, status: 'retry' })
      }
    }

    const now = new Date().toISOString()
    for (const policy of channel.sources) {
      if (!sourceKeyPattern.test(policy.id)) continue
      const error = errors.has(policy.id)
      requireDb(await db.from('monitor_source_state').upsert({
        owner_id: channel.ownerId, source_key: 'email:' + channelId + ':' + policy.id,
        name: policy.name, last_run_at: now, last_error: error ? 'import_failed' : null,
        ...(error ? {} : { last_success_at: now }),
      }))
    }
    return respond({ items: result })
  } catch {
    return respond({ status: 'temporary_error' }, 503)
  }
}
