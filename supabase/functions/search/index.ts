import { createClient } from '@supabase/supabase-js'
import { flightProviderConfig } from './budget.ts'
import {
  emptyFlightResult,
  type FlightHealth,
  type FlightSearchResult,
  type FlightStatus,
} from './contracts.ts'
import { queryDigest, returnCursors } from './cursor.ts'
import { parseSearchRequest, todayInBrazil } from './request.ts'
import { serpApiProvider } from './serpapi.ts'

const maxBodySize = 24 * 1024
const clientOptions = {
  auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
}

function storedKey(dictionary: string, legacy: string) {
  try {
    const key = JSON.parse(Deno.env.get(dictionary) ?? '{}').default
    if (typeof key === 'string' && key) return key
  } catch {
    /* A CLI local pode disponibilizar apenas as chaves legadas. */
  }
  return Deno.env.get(legacy)
}

async function readJson(request: Request): Promise<unknown> {
  if (
    !request.headers.get('content-type')?.includes('application/json') ||
    Number(request.headers.get('content-length')) > maxBodySize ||
    !request.body
  )
    throw new Error('invalid body')
  const reader = request.body.getReader()
  const decoder = new TextDecoder()
  const parts: string[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maxBodySize) {
      await reader.cancel()
      throw new Error('oversized body')
    }
    parts.push(decoder.decode(value, { stream: true }))
  }
  parts.push(decoder.decode())
  return JSON.parse(parts.join(''))
}

const limitedMessages: Partial<Record<FlightStatus, string>> = {
  rate_limited: 'O limite de chamadas em sequência foi atingido. Aguarde e tente novamente.',
  quota_exhausted:
    'O orçamento de chamadas para esta consulta se esgotou. Use a pesquisa externa ou consulte após a renovação.',
  in_progress: 'Uma consulta igual já está em andamento. Aguarde alguns segundos.',
  not_configured: 'A busca integrada precisa de configuração.',
  access_denied: 'A busca integrada exige acesso ativo à família.',
}

export async function handleFlightSearch(request: Request) {
  const origin = request.headers.get('origin')
  const allowlist = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean)
  const headers = new Headers({
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
  })
  const json = (result: FlightSearchResult | FlightHealth, status = 200) =>
    new Response(JSON.stringify(result), { status, headers })
  if (origin && !allowlist.includes(origin))
    return json(emptyFlightResult('flights', 'access_denied'), 403)
  if (origin) headers.set('Access-Control-Allow-Origin', origin)
  headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS')
  headers.set(
    'Access-Control-Allow-Headers',
    'authorization, x-client-info, apikey, content-type, x-supabase-api-version',
  )
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
  if (request.method !== 'POST')
    return json(emptyFlightResult('flights', 'invalid_request', 'Use POST.'), 405)

  const bearer = request.headers.get('authorization')
  if (!bearer?.startsWith('Bearer ') || bearer.length > 4096) {
    return json(
      emptyFlightResult('flights', 'access_denied', 'Entre na sua conta para consultar voos.'),
      401,
    )
  }
  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const publicKey = storedKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY')
  const serviceKey = storedKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !publicKey || !serviceKey) {
    return json(
      emptyFlightResult('flights', 'not_configured', 'A busca integrada não está disponível.'),
      503,
    )
  }

  try {
    const userClient = createClient(supabaseUrl, publicKey, {
      ...clientOptions,
      global: { headers: { Authorization: bearer } },
    })
    const { data: auth, error: authError } = await userClient.auth.getUser(bearer.slice(7))
    if (authError || !auth.user) {
      return json(
        emptyFlightResult('flights', 'access_denied', 'Sua sessão expirou. Entre novamente.'),
        401,
      )
    }
    const { data: member, error: memberError } = await userClient.rpc('is_active_member')
    if (memberError) throw memberError
    if (member !== true)
      return json(emptyFlightResult('flights', 'access_denied', limitedMessages.access_denied), 403)

    let input: unknown
    try {
      input = await readJson(request)
    } catch {
      return json(
        emptyFlightResult('flights', 'invalid_request', 'A consulta precisa de parâmetros válidos.'),
        400,
      )
    }

    const userId = auth.user.id
    const service = createClient(supabaseUrl, serviceKey, clientOptions)
    const now = new Date()
    const config = flightProviderConfig((name) => Deno.env.get(name), now)
    if (input && typeof input === 'object' && 'intent' in input && input.intent === 'health') {
      const { data: admin, error: adminError } = await userClient.rpc('is_family_admin')
      if (adminError) throw adminError
      if (!config || admin !== true) return json({ configured: Boolean(config), admin: admin === true })
      const { data: stats, error: statsError } = await service.rpc('flight_search_budget', {
        p_period_start: config.period.start,
        p_period_end: config.period.end,
      })
      if (statsError) throw statsError
      return json({
        ...stats,
        configured: true,
        admin: true,
        monthlyCap: config.monthlyCap,
        renewsAt: config.period.end,
      })
    }

    const today = todayInBrazil()
    const parsed = parseSearchRequest(input, today)
    if (!parsed.request) return json(emptyFlightResult('flights', 'invalid_request', parsed.error), 400)
    const search = parsed.request
    if (!config)
      return json(
        emptyFlightResult(
          search.mode,
          'not_configured',
          'Use a busca externa ou cadastre uma cotação. A busca integrada ainda não foi configurada.',
        ),
      )

    const provider = serpApiProvider(config.apiKey)
    const firstQuery = provider.query(search, today)
    // O cache guarda a resposta normalizada que também depende dos filtros locais.
    const cacheKey = (params: URLSearchParams) =>
      `${params}&milhas_budget_minor=${search.maxPriceMinor ?? ''}`
    const cursors = await returnCursors(
      config.cursorSecret,
      userId,
      await queryDigest(cacheKey(firstQuery)),
      now.getTime(),
    )
    const selected = search.returnToken ? await cursors.read(search.returnToken) : undefined
    if (search.returnToken && !selected) {
      return json(
        emptyFlightResult(
          search.mode,
          'invalid_request',
          'A seleção da ida expirou ou a pesquisa mudou. Escolha a ida novamente.',
        ),
        400,
      )
    }

    const params = selected ? provider.query(search, today, selected.token) : firstQuery
    const queryHash = await queryDigest(cacheKey(params))
    const sharedArgs = { p_user: userId, p_query_hash: queryHash }
    const { data: claim, error: claimError } = await service.rpc('claim_flight_search', {
      ...sharedArgs,
      p_purpose: search.mode === 'flights' ? 'interactive' : 'planning',
      p_period_start: config.period.start,
      p_period_end: config.period.end,
      p_monthly_cap: config.monthlyCap,
      p_use_cache: config.cacheSeconds > 0,
    })
    if (claimError || !claim?.status) throw new Error('reservation failed')
    if (claim.status === 'cached') {
      const cached: FlightSearchResult = claim.result
      return json({
        ...cached,
        cached: true,
        flights: cached.flights.map((flight) => ({ ...flight, freshness: 'cached' })),
      })
    }
    if (claim.status !== 'reserved') {
      const status: FlightStatus = claim.status
      return json({
        ...emptyFlightResult(search.mode, status, limitedMessages[status]),
        retryAt: claim.retryAt,
      })
    }

    const result = await provider.search(search, params, {
      selected,
      startedAt: now.getTime(),
      today,
      makeReturnToken: cursors.create,
    })
    const { error: finishError } = await service.rpc('finish_flight_search', {
      ...sharedArgs,
      p_id: claim.id,
      p_outcome: result.status,
      p_cache_seconds: config.cacheSeconds,
      p_result: config.cacheSeconds > 0 ? result : null,
    })
    if (finishError) console.error('flight_search_finish_failed')
    return json(result)
  } catch {
    // As respostas de terceiros e credenciais ficam fora dos logs.
    return json(
      emptyFlightResult('flights', 'temporary_error', 'A consulta não pôde ser concluída agora.'),
      503,
    )
  }
}

Deno.serve(handleFlightSearch)
