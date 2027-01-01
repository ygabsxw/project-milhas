import { dbRows, requireDb, uuidPattern, type AdminDb, type MonitorRuntime } from '../_shared/monitor-db.ts'
import { matchesSecret, readBody, sha256 } from '../_shared/monitor-security.ts'
import { collectFeeds } from './feeds.ts'
import { dispatchDue, matchDue } from './queue.ts'

function cors(request: Request, env: MonitorRuntime['env']): HeadersInit | undefined {
  const origin = request.headers.get('origin')
  if (!origin) return {}
  const allowedOrigins = (env('ALLOWED_ORIGINS') || '').split(',').map((entry) => entry.trim())
  if (!allowedOrigins.includes(origin)) return
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  }
}

function telegramUsername(env: MonitorRuntime['env']): string | undefined {
  const username = env('TELEGRAM_BOT_USERNAME')
  return typeof username === 'string' && /^[a-zA-Z][a-zA-Z0-9_]{4,31}$/.test(username) &&
    env('TELEGRAM_BOT_TOKEN') && env('TELEGRAM_WEBHOOK_SECRET') ? username : undefined
}

async function getStatus(db: AdminDb, userId: string, admin: boolean, env: MonitorRuntime['env']) {
  const link = requireDb(await db.from('monitor_telegram_links').select('linked_chat_id,pending_chat_id,token_expires_at')
    .eq('owner_id', userId).maybeSingle())
  const pending = link?.pending_chat_id && Date.parse(link.token_expires_at) > Date.now()
  const status = {
    telegram: {
      configured: Boolean(telegramUsername(env)),
      linked: Boolean(link?.linked_chat_id),
      pendingChat: pending ? '…' + String(link!.pending_chat_id).slice(-4) : undefined,
    },
    queue: { pending: 0, failed: 0, sent: 0 },
    reviewCount: 0,
    sources: [] as object[],
    failedJobs: [] as object[],
  }
  if (!admin) return status
  const [sources, matching, telegram, reviews, sent, matchFailed, sendFailed] = await Promise.all([
    db.from('monitor_source_state').select('source_key,paused,name,last_run_at,last_success_at,last_error,next_run_at')
      .eq('owner_id', userId).order('name').limit(50),
    db.from('monitor_match_queue').select('id', { count: 'exact', head: true }).eq('owner_id', userId)
      .eq('status', 'pending'),
    db.from('monitor_telegram_outbox').select('id', { count: 'exact', head: true }).eq('owner_id', userId)
      .eq('status', 'pending'),
    db.from('records').select('id', { count: 'exact', head: true }).eq('owner_id', userId)
      .eq('kind', 'offer').filter('data->>review', 'eq', 'true'),
    db.from('monitor_telegram_outbox').select('id', { count: 'exact', head: true }).eq('owner_id', userId)
      .eq('status', 'sent'),
    db.from('monitor_match_queue').select('id,finished_at', { count: 'exact' }).eq('owner_id', userId)
      .eq('status', 'failed').order('finished_at', { ascending: false }).limit(15),
    db.from('monitor_telegram_outbox').select('id,next_run_at', { count: 'exact' }).eq('owner_id', userId)
      .eq('status', 'failed').order('next_run_at', { ascending: false }).limit(15),
  ])
  status.queue = {
    pending: (matching.count ?? 0) + (telegram.count ?? 0),
    failed: (matchFailed.count ?? 0) + (sendFailed.count ?? 0),
    sent: sent.count ?? 0,
  }
  status.reviewCount = reviews.count ?? 0
  status.sources = dbRows(sources)
  status.failedJobs = [
    ...dbRows(matchFailed).map((job) => ({ id: job.id, kind: 'matching', updatedAt: job.finished_at })),
    ...dbRows(sendFailed).map((job) => ({ id: job.id, kind: 'telegram', updatedAt: job.next_run_at })),
  ]
  if ([matching, telegram, reviews, sent].some((row) => row.error)) throw new Error('database_error')
  return status
}

export async function runMonitoring(db: AdminDb, env: MonitorRuntime['env']) {
  requireDb(await db.rpc('monitor_housekeeping'))
  await Promise.all([collectFeeds(db, env), matchDue(db), db.rpc('monitor_due_reminders').then(requireDb)])
  await dispatchDue(db, telegramUsername(env) ? env('TELEGRAM_BOT_TOKEN') : undefined)
}

export const createHandler = ({ env, adminDb, authenticate }: MonitorRuntime) => async (request: Request) => {
  const headers = cors(request, env)
  if (!headers) return new Response(null, { status: 403 })
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
  const response = (body: unknown, status = 200) =>
    Response.json(body, { status, headers: { ...headers, 'Cache-Control': 'no-store' } })
  if (request.method !== 'POST') return response({ status: 'method_not_allowed' }, 405)

  try {
    const secret = request.headers.get('x-milhas-cron-secret')
    if (secret) {
      if (!await matchesSecret(secret, env('MONITOR_CRON_SECRET'))) return response({ status: 'unauthorized' }, 401)
      await runMonitoring(adminDb(), env)
      return response({ status: 'processed' })
    }

    const authToken = request.headers.get('authorization')?.match(/^Bearer ([\w.-]+)$/i)?.[1]
    if (!authToken || authToken.length > 5000) return response({ status: 'unauthorized' }, 401)
    const db = adminDb()
    const userId = await authenticate(authToken)
    if (!userId) return response({ status: 'unauthorized' }, 401)
    const member = requireDb(await db.from('family_members').select('role')
      .eq('user_id', userId).eq('active', true).maybeSingle())
    if (!member) return response({ status: 'unauthorized' }, 403)

    let body
    try { body = JSON.parse(await readBody(request, 1500)) } catch { return response({ status: 'invalid_body' }, 400) }
    switch (body?.action) {
      case 'status':
        return response(await getStatus(db, userId, member.role === 'admin', env))
      case 'telegram_link': {
        const bot = telegramUsername(env)
        if (!bot) return response({ status: 'not_configured' }, 503)
        const token = Array.from(crypto.getRandomValues(new Uint8Array(24)), (byte) => byte.toString(16).padStart(2, '0')).join('')
        requireDb(await db.from('monitor_telegram_links').upsert({
          owner_id: userId, pending_chat_id: null, token_hash: await sha256(token),
          token_expires_at: new Date(Date.now() + 600_000).toISOString(),
        }, { onConflict: 'owner_id' }))
        return response({ url: 'https://t.me/' + bot + '?start=' + token })
      }
      case 'telegram_confirm': {
        if (!telegramUsername(env)) return response({ status: 'not_configured' }, 503)
        const ok = requireDb(await db.rpc('monitor_confirm_telegram', { member_id: userId }))
        return ok ? response({ status: 'linked' }) : response({ status: 'waiting_for_telegram' }, 409)
      }
      case 'telegram_disconnect':
        requireDb(await db.from('monitor_telegram_links').delete().eq('owner_id', userId))
        return response({ status: 'disconnected' })
      case 'pause_feed': {
        if (member.role !== 'admin' || typeof body.key !== 'string' ||
            !/^feed:[a-z0-9_-]{1,48}$/.test(body.key) || typeof body.paused !== 'boolean')
          return response({ status: 'forbidden' }, 403)
        const row = requireDb(await db.from('monitor_source_state').update({paused:body.paused})
          .eq('owner_id',userId).eq('source_key',body.key).select('source_key').maybeSingle())
        return row ? response({status:'updated'}) : response({status:'unavailable'},404)
      }
      case 'retry':
      case 'dismiss': {
        if (member.role !== 'admin' || !['matching', 'telegram'].includes(body.kind) || !uuidPattern.test(body.id)) {
          return response({ status: 'forbidden' }, 403)
        }
        const table = body.kind === 'matching' ? 'monitor_match_queue' : 'monitor_telegram_outbox'
        const fields = body.action === 'dismiss' ? { status: 'skipped' }
          : { next_run_at: new Date().toISOString(), attempts: 0, lease: null, status: 'pending' }
        const row = requireDb(await db.from(table).update(fields)
          .eq('id', body.id).eq('owner_id', userId).eq('status', 'failed').select('id').maybeSingle())
        return row ? response({ status: 'updated' }) : response({ status: 'unavailable' }, 404)
      }
      default:
        return response({ status: 'invalid_action' }, 400)
    }
  } catch {
    return response({ status: 'temporary_error' }, 503)
  }
}
