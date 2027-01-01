import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

const db = new PGlite()
const a = '82a2958a-1111-4444-8888-3693b8a3d365'
const b = '933011a7-1111-4444-8888-3693b8a3d365'
const family = '137874fd-2222-4444-8888-3693b8a3d365'
const day = 24 * 60 * 60 * 1000
const start = new Date(Date.now() - day).toISOString()
const end = new Date(Date.now() + 29 * day).toISOString()
const hash = (letter: string) => letter.repeat(64)

beforeAll(async () => {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
    $$;
    create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz, is_anonymous boolean default false, raw_user_meta_data jsonb);
  `)
  for (const file of [
    '001_foundation.sql',
    '002_flight_search.sql',
    '003_monitoring.sql',
    '004_public_feeds.sql',
  ]) {
    await db.exec(readFileSync(new URL(`../supabase/migrations/${file}`, import.meta.url), 'utf8'))
  }
  await db.query('insert into auth.users (id) values ($1), ($2)', [a, b])
  await db.query('insert into public.families (id, name) values ($1, $2)', [family, 'Fixture'])
  await db.query(
    "insert into public.family_members (user_id, family_id, role, display_name) values ($1, $3, 'admin', 'Ana'), ($2, $3, 'member', 'Bruno')",
    [a, b, family],
  )
}, 20_000)

beforeEach(async () => {
  await db.exec('truncate milhas_private.flight_search_leases, milhas_private.flight_search_usage')
})
afterAll(async () => {
  await db.close()
})

async function claim(
  userId: string,
  key: string,
  cap = 250,
  purpose = 'interactive',
  role = 'service_role',
  cache = true,
) {
  return db.transaction(async (tx) => {
    await tx.exec(
      role === 'authenticated' ? 'set local role authenticated' : 'set local role service_role',
    )
    const { rows } = await tx.query<{ claim: { status: string; id?: string; result?: unknown } }>(
      'select public.claim_flight_search($1, $2, $3, $4, $5, $6, $7) as claim',
      [userId, hash(key), purpose, start, end, cap, cache],
    )
    return rows[0].claim
  })
}

async function finish(userId: string, key: string, id?: string, ttl = 60) {
  await db.query("select public.finish_flight_search($1, $2, $3, 'ok', $4, '{\"fixture\": true}')", [
    userId,
    hash(key),
    id,
    ttl,
  ])
}

describe('Orçamento atômico SQL da busca', () => {
  it('bloqueia RPC no frontend e membros revogados, inclusive para eventual cache', async () => {
    await expect(claim(a, 'a', 250, 'interactive', 'authenticated')).rejects.toMatchObject({
      code: '42501',
    })
    const original = await claim(b, 'a')
    await finish(b, 'a', original.id)
    await db.query('update public.family_members set active = false where user_id = $1', [b])
    try {
      expect((await claim(b, 'a')).status).toBe('access_denied')
    } finally {
      await db.query('update public.family_members set active = true where user_id = $1', [b])
    }
  })

  it('consolida a mesma chamada, isola cache e permite operação sem cache', async () => {
    const attempts = await Promise.all([claim(a, 'a'), claim(a, 'a')])
    expect(attempts.map((value) => value.status).sort()).toEqual(['in_progress', 'reserved'])
    await finish(a, 'a', attempts.find((row) => row.status === 'reserved')?.id)
    expect(await claim(a, 'a')).toMatchObject({ status: 'cached', result: { fixture: true } })
    expect((await claim(b, 'a')).status).toBe('reserved')
    const next = await claim(a, 'a', 250, 'interactive', 'service_role', false)
    expect(next.status).toBe('reserved')
    await finish(a, 'a', next.id, 0)
    expect((await claim(a, 'a')).status).toBe('reserved')
  })

  it('preserva consumo em timeout e teto compartilhado entre membros', async () => {
    const attempts = await Promise.all([claim(a, 'a', 1), claim(b, 'b', 1)])
    expect(attempts.map((value) => value.status).sort()).toEqual(['quota_exhausted', 'reserved'])
    await db.exec(
      "update milhas_private.flight_search_leases set expires_at = clock_timestamp() - interval '1 second'",
    )
    expect((await claim(a, 'a', 1)).status).toBe('quota_exhausted')
    expect((await claim(a, 'a', 251)).status).toBe('not_configured')
  })

  it('reserva verba para busca direta e limita rajadas por membro', async () => {
    expect((await claim(a, 'a', 8, 'planning')).status).toBe('reserved')
    expect((await claim(a, 'b', 8, 'planning')).status).toBe('reserved')
    expect((await claim(a, 'c', 8, 'planning')).status).toBe('quota_exhausted')
    expect((await claim(a, 'd', 8)).status).toBe('reserved')
    expect((await claim(a, 'e', 8)).status).toBe('rate_limited')
    expect((await claim(b, 'f', 8)).status).toBe('reserved')
  })
})

it('limita a distribuição de feeds públicos à família ativa e permite pausa', async () => {
  const key = 'feed:fixture'
  const query = 'select * from public.public_feed_recipients($1,$2)'
  expect((await db.query(query, [a, [a, b]])).rows).toEqual([{ user_id: b }])
  expect((await db.query(query, [b, [a]])).rows).toEqual([])
  const claimFeed = () =>
    db.query("select lease from public.monitor_claim_feed($1,$2,'Teste')", [a, key])
  expect((await claimFeed()).rows).toHaveLength(1)
  await db.exec('update public.monitor_source_state set paused=true, next_run_at=now()')
  expect((await claimFeed()).rows).toHaveLength(0)
  await db.query('update public.family_members set active=false where user_id=$1', [b])
  expect((await db.query(query, [a, [b]])).rows).toEqual([])
  await db.query('update public.family_members set active=true where user_id=$1', [b])
})
