import { Pool } from 'pg'
import { createRemoteJWKSet, jwtVerify } from 'jose'
import { uuidPattern } from '../../supabase/functions/_shared/monitor-db.ts'
import { neonDatabase } from './database.ts'
import { createFlightHandler } from '../../supabase/functions/search/handler.ts'
import {
  createHandler as createMonitor,
  runMonitoring,
} from '../../supabase/functions/monitor/handler.ts'
import { createHandler as createIngest } from '../../supabase/functions/ingest-email/handler.ts'
import { createHandler as createTelegram } from '../../supabase/functions/telegram-webhook/handler.ts'

let pool: Pool | undefined
let jwks: ReturnType<typeof createRemoteJWKSet> | undefined
const env = (name: string) => process.env[name]

const db = neonDatabase(async (statement, values) => {
  const connectionString = env('DATABASE_URL_UNPOOLED') ?? env('DATABASE_URL')
  if (!connectionString) throw new Error('database_not_configured')
  pool ??= new Pool({ connectionString, max: 6, statement_timeout: 8000, connectionTimeoutMillis: 6000 })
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
  const authUrl = env('NEON_AUTH_BASE_URL')
  const jwksUrl = env('NEON_AUTH_JWKS_URL')
  if (!authUrl || !jwksUrl) throw new Error('auth_not_configured')
  const issuer = new URL(authUrl).origin
  jwks ??= createRemoteJWKSet(new URL(jwksUrl), { timeoutDuration: 4000 })
  let userId: string
  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer,
      audience: issuer,
      algorithms: ['EdDSA'],
      requiredClaims: ['sub', 'exp'],
    })
    if (!payload.sub || !uuidPattern.test(payload.sub) || payload.role !== 'authenticated') return null
    userId = payload.sub
  } catch {
    return null
  }
  const { data, error } = await db
    .from('family_members')
    .select('role')
    .eq('user_id', userId)
    .eq('active', true)
    .maybeSingle()
  if (error) throw new Error('membership_unavailable')
  return { userId, active: !!data, admin: data?.role === 'admin' }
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
