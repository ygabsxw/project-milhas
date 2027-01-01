import { requireDb, type MonitorRuntime } from '../_shared/monitor-db.ts'
import { matchesSecret, readBody, sha256 } from '../_shared/monitor-security.ts'

export const createHandler = ({ env, adminDb }: MonitorRuntime) => async (request: Request) => {
  if (request.method !== 'POST') return new Response(null, { status: 405 })
  const secret = env('TELEGRAM_WEBHOOK_SECRET')
  if (!secret || !env('TELEGRAM_BOT_TOKEN')) return new Response(null, { status: 503 })
  if (!await matchesSecret(request.headers.get('x-telegram-bot-api-secret-token'), secret)) {
    return new Response(null, { status: 401 })
  }

  let message
  try { message = JSON.parse(await readBody(request, 16_000))?.message }
  catch { return new Response(null, { status: 400 }) }
  if (message?.chat?.type !== 'private' || !Number.isSafeInteger(message.chat.id) ||
      message.from?.id !== message.chat.id || typeof message.text !== 'string') {
    return new Response(null, { status: 204 })
  }
  try {
    const token = message.text.match(/^\/start ([a-f0-9]{48})$/)?.[1]
    if (token) requireDb(await adminDb().rpc('monitor_bind_telegram', {
      token_digest: await sha256(token), target_chat: message.chat.id,
    }))
    if (message.text === '/stop') requireDb(await adminDb().from('monitor_telegram_links')
      .delete().eq('linked_chat_id', message.chat.id))
    return new Response(null, { status: 204 })
  } catch {
    return new Response(null, { status: 503 })
  }
}
