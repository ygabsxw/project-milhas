import { Pool } from 'pg'
import { neonDatabase } from './database.ts'
import { createFlightHandler } from '../../supabase/functions/search/handler.ts'
import {
  createHandler as createMonitor,
  runMonitoring,
} from '../../supabase/functions/monitor/handler.ts'
import { createHandler as createIngest } from '../../supabase/functions/ingest-email/handler.ts'
import { createHandler as createTelegram } from '../../supabase/functions/telegram-webhook/handler.ts'

let pool: Pool | undefined
const env = (name: string) => process.env[name]

const db = neonDatabase(async (statement, values) => {
  if (!env('DATABASE_URL')) throw new Error('database_not_configured')
  pool ??= new Pool({ connectionString: env('DATABASE_URL'), max: 6, statement_timeout: 8000 })
  const connection = await pool.connect()
  try {
    await connection.query('begin')
    await connection.query('set local role avoa_worker')
    const { rows } = await connection.query(statement, values)
    await connection.query('commit')
    return rows
  } catch (error) {
    await connection.query('rollback').catch(() => {})
    throw error
  } finally {
    connection.release()
  }
})

async function authenticate(token: string) {
  const endpoint = env('NEON_DATA_API_URL')
  if (!endpoint) throw new Error('data_api_not_configured')
  const response = await fetch(endpoint.replace(/\/$/, '') + '/rpc/avoa_session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: '{}',
    signal: AbortSignal.timeout(5000),
  })
  if (response.status === 401 || response.status === 403) return null
  if (!response.ok) throw new Error('data_api_unavailable')
  const [session] = (await response.json()) as { user_id: string; active: boolean; admin: boolean }[]
  return session && { userId: session.user_id, active: session.active, admin: session.admin }
}

const runtime = {
  env,
  adminDb: () => db,
  authenticate: async (token: string) => (await authenticate(token))?.userId ?? null,
}
const routes = new Map([
  ['/search', createFlightHandler({ ...runtime, authenticate })],
  ['/monitor', createMonitor(runtime)],
  ['/ingest-email', createIngest(runtime)],
  ['/telegram-webhook', createTelegram(runtime)],
])

const server = {
  async fetch(request: Request) {
    const { pathname } = new URL(request.url)
    if (pathname === '/tasks/monitor') {
      // O gateway Neon remove os cabeçalhos x-neon-* enviados por clientes HTTP.
      if (request.method !== 'POST' || !request.headers.get('x-neon-trigger-invocation-id'))
        return new Response(null, { status: 403 })
      try {
        await runMonitoring(db, env)
        return Response.json({ status: 'processed' })
      } catch {
        return Response.json({ status: 'temporary_error' }, { status: 503 })
      }
    }
    const route = routes.get(pathname)
    return route ? route(request) : new Response(null, { status: 404 })
  },
}

export default server
