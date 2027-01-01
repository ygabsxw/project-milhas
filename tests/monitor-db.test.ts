import { readFileSync } from 'node:fs'
import { PGlite, type Transaction } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const db = new PGlite()
const admin = 'e1ec7419-ff1e-4dd2-93e9-92545f7c1180'
const member = 'e3ac2d7a-cf94-457b-9b29-dbfa229cc2c5'
const family = 'e64c5ca5-c6a1-4aa0-bfb8-eec1fe435302'
const alert = '1240c124-c998-4f65-9992-b593c35956d1'
const offer = {
  title: 'Cotação sintética',
  source: 'Fixture',
  kind: 'quote',
  freshness: 'manual',
  category: 'flight',
  price: 50000,
  observedAt: '2027-01-01T12:00:00.000Z',
  expiresAt: '2099-02-01T00:00:00.000Z',
}

async function asRole<T>(role: 'service_role' | 'authenticated', run: (tx: Transaction) => Promise<T>) {
  return db.transaction(async (tx) => {
    await tx.exec('set local role ' + role)
    if (role === 'authenticated')
      await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [member])
    return run(tx)
  })
}

async function importFixture(id: string, digest: string, item: typeof offer, owner = admin) {
  const result = await asRole('service_role', (tx) =>
    tx.query<{ status: string }>(
      "select public.monitor_import($1, 'email:fixture', 'Fixture', $2, $3, 'campanha-fixa', $4, $5) as status",
      [owner, id, digest, item.observedAt, JSON.stringify(item)],
    ),
  )
  return result.rows[0].status
}

beforeAll(async () => {
  await db.exec(
    [
      'create role anon;',
      'create role authenticated;',
      'create role service_role bypassrls;',
      'create schema auth;',
      'grant usage on schema auth to anon, authenticated, service_role;',
      "create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid; $$;",
      'create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz,',
      'is_anonymous boolean not null default false, raw_user_meta_data jsonb);',
    ].join('\n'),
  )
  for (const file of ['001_foundation.sql', '003_monitoring.sql']) {
    await db.exec(readFileSync(new URL('../supabase/migrations/' + file, import.meta.url), 'utf8'))
  }
  await db.query('insert into auth.users (id) values ($1), ($2)', [admin, member])
  await db.query("insert into public.families (id,name) values ($1,'Teste')", [family])
  await db.query(
    "insert into public.family_members values ($1,$3,'admin','Teste A', true, now()),($2,$3,'member','Teste B', true, now())",
    [admin, member, family],
  )
  await db.query(
    'insert into public.records (id,owner_id,kind,data) values ($1,$2,\'alert\',\'{"name":"Teste","mode":"immediate","telegram":true}\')',
    [alert, admin],
  )
}, 20_000)

afterAll(() => db.close())

describe('Migração de monitoramento em PostgreSQL', () => {
  it('deduplica reentrega, mantém versões e preserva cotações recentes', async () => {
    expect(await importFixture('1', 'd1', offer)).toBe('imported')
    expect(await importFixture('1', 'd1', offer)).toBe('duplicate')
    expect(await importFixture('2', 'd1', offer)).toBe('duplicate')
    expect(
      await importFixture('3', 'd2', { ...offer, price: 42000, observedAt: '2027-01-01T14:00:00Z' }),
    ).toBe('imported')
    await importFixture('4', 'd3', { ...offer, price: 38000 })
    const { rows } = await db.query<{ price: string }>(
      "select data->>'price' as price from public.records where owner_id = $1 and kind = 'offer'",
      [admin],
    )
    expect(rows).toEqual([{ price: '42000' }])
    const versions = await db.query<{ version: number }>(
      'select version from public.offer_versions order by version',
    )
    expect(versions.rows.map(({ version }) => version)).toEqual([1, 2])
    const statuses = await db.query<{ status: string }>(
      'select status from public.monitor_match_queue order by status',
    )
    expect(statuses.rows.map(({ status }) => status)).toEqual(['pending', 'skipped'])
  })

  it('protege o histórico e os jobs privados de outro familiar', async () => {
    await expect(
      asRole('authenticated', (tx) => tx.query('select * from public.monitor_inbox')),
    ).rejects.toMatchObject({ code: '42501' })
    await expect(
      asRole('authenticated', (tx) => tx.query('select * from public.monitor_claim_matches()')),
    ).rejects.toMatchObject({ code: '42501' })
    expect(
      (
        await asRole('authenticated', (tx) =>
          tx.query("select * from public.records where kind = 'offer'"),
        )
      ).rows,
    ).toEqual([])
  })

  it('aplica leases, cria uma notificação por versão e exige confirmação de vínculo', async () => {
    await db.query(
      "insert into public.monitor_telegram_links (owner_id, token_hash, token_expires_at) values ($1, 'token-fixture', now() + interval '10 minutes')",
      [admin],
    )
    expect(
      (
        await asRole('service_role', (tx) =>
          tx.query("select public.monitor_bind_telegram('token-fixture', 1001) as ok"),
        )
      ).rows,
    ).toEqual([{ ok: true }])
    expect(
      (
        await asRole('service_role', (tx) =>
          tx.query("select public.monitor_bind_telegram('token-fixture', 1002) as ok"),
        )
      ).rows,
    ).toEqual([{ ok: false }])
    expect((await db.query('select linked_chat_id from public.monitor_telegram_links')).rows).toEqual([
      { linked_chat_id: null },
    ])
    expect(
      (
        await asRole('service_role', (tx) =>
          tx.query('select public.monitor_confirm_telegram($1) as ok', [admin]),
        )
      ).rows,
    ).toEqual([{ ok: true }])
    const { rows } = await asRole('service_role', (tx) =>
      tx.query<{ id: string; lease: string }>('select id,lease from public.monitor_claim_matches()'),
    )
    expect(rows).toHaveLength(1)
    expect(
      (await asRole('service_role', (tx) => tx.query('select id from public.monitor_claim_matches()')))
        .rows,
    ).toEqual([])
    const job = rows[0]
    const send = (lease: string) =>
      asRole('service_role', (tx) =>
        tx.query(
          "select public.monitor_publish_match($1,$2,$3,'Aviso sintético','Condições de teste',now()) as ok",
          [job.id, lease, alert],
        ),
      )
    expect((await send(member)).rows).toEqual([{ ok: false }])
    expect((await send(job.lease)).rows).toEqual([{ ok: true }])
    expect((await send(job.lease)).rows).toEqual([{ ok: false }])
    expect((await db.query("select id from public.records where kind='notice'")).rows).toHaveLength(1)
    expect(
      (
        await asRole('service_role', (tx) =>
          tx.query('select chat_id, attempts from public.monitor_claim_telegram()'),
        )
      ).rows,
    ).toEqual([{ chat_id: 1001, attempts: 1 }])
    expect(
      (await asRole('service_role', (tx) => tx.query('select id from public.monitor_claim_telegram()')))
        .rows,
    ).toEqual([])
  })

  it('publica uma correção de oferta após mudança relevante sem duplicar o aviso', async () => {
    const expire = {
      ...offer,
      observedAt: '2027-01-01T15:00:00Z',
      expiresAt: new Date(Date.now() - 60_000).toISOString(),
      review: true,
    }
    expect(await importFixture('6', 'd5', expire)).toBe('review')
    // O parser deixa uma versão ambígua em revisão quando existe uma oferta confirmada.
    // A correção explícita abaixo simula uma revisão manual pelo titular.
    await db.query("update public.records set data = $2 where owner_id = $1 and kind = 'offer'", [
      admin,
      JSON.stringify({ ...expire, review: false }),
    ])
    const { rows } = await asRole('service_role', (tx) =>
      tx.query<{ id: string; lease: string }>('select id,lease from public.monitor_claim_matches()'),
    )
    expect(rows).toHaveLength(1)
    const apply = () =>
      asRole('service_role', (tx) =>
        tx.query(
          "select public.monitor_publish_match($1,$2,$3,'Atualização','Revise as condições',now(),'correction') as ok",
          [rows[0].id, rows[0].lease, alert],
        ),
      )
    expect((await apply()).rows).toEqual([{ ok: true }])
    expect((await apply()).rows).toEqual([{ ok: false }])
    const notices = await db.query<{ event: string }>(
      "select data->>'eventType' as event from public.records where kind = 'notice' order by data->>'createdAt'",
    )
    expect(notices.rows.map(({ event }) => event)).toEqual(['match', 'correction'])
    // Reconstitui um lote antigo para exercitar a guarda temporal além da versão.
    await db.exec(
      "update public.monitor_match_queue q set updated_offer = r.data - 'observedAt' from public.records r where r.id = q.offer_id",
    )
    await db.exec('update public.monitor_telegram_outbox set next_run_at = now()')
    const ready = await asRole('service_role', (tx) =>
      tx.query<{ id: string }>('select id from public.monitor_claim_telegram()'),
    )
    expect(ready.rows).toHaveLength(1)
    const onlyCorrection = await db.query<{ event: string }>(
      "select n.data->>'eventType' as event from public.monitor_telegram_outbox q join public.records n on n.id = q.notice_id where q.id = $1",
      [ready.rows[0].id],
    )
    expect(onlyCorrection.rows).toEqual([{ event: 'correction' }])
  })

  it('pausa envio depois da revogação e impede novas coletas para o membro', async () => {
    await db.query('update public.family_members set active = false where user_id = $1', [admin])
    await db.exec('update public.monitor_telegram_outbox set next_run_at = now()')
    expect(
      (await asRole('service_role', (tx) => tx.query('select id from public.monitor_claim_telegram()')))
        .rows,
    ).toEqual([])
    expect((await db.query('select status from public.monitor_telegram_outbox')).rows).toEqual([
      { status: 'skipped' },
      { status: 'skipped' },
    ])
    await expect(importFixture('5', 'd4', offer)).rejects.toThrow('inactive_member')
  })

  it('agenda a primeira avaliação de ofertas programadas a partir da abertura', async () => {
    const startsAt = new Date(Date.now() + 86_400_000).toISOString()
    expect(await importFixture('futuro', 'futuro', { ...offer, ...{ startsAt } }, member)).toBe(
      'imported',
    )
    const planned = await db.query<{ id: string; next_run_at: Date }>(
      'select id,next_run_at from public.monitor_match_queue where owner_id = $1',
      [member],
    )
    expect(planned.rows[0].next_run_at.toISOString()).toBe(startsAt)
    const ready = await asRole('service_role', (tx) =>
      tx.query<{ id: string }>('select id from public.monitor_claim_matches()'),
    )
    expect(ready.rows.map(({ id }) => id)).not.toContain(planned.rows[0].id)
  })

  it('lembra vencimento e crédito do titular uma vez, sem outbox externo', async () => {
    await db.query(
      "insert into public.records (owner_id,kind,data) values ($1,'wallet',jsonb_build_object('program','Teste','points',1000,'expires',((now() at time zone 'America/Sao_Paulo')::date + 3)::text)),($1,'wallet',$2),($1,'wallet',$3)",
      [
        member,
        JSON.stringify({ program: 'Inválido', points: 1000, expires: '2027-02-31' }),
        JSON.stringify({ program: 'Data distante', points: 1000, expires: '2099-02-15' }),
      ],
    )
    const { rows } = await db.query<{ id: string }>(
      "insert into public.records (owner_id,kind,data) values ($1,'offer',$2) returning id",
      [
        member,
        JSON.stringify({
          ...offer,
          category: 'transfer',
          creditAt: new Date(Date.now() - 86_400_000).toISOString(),
        }),
      ],
    )
    await db.query(
      "insert into public.records (owner_id,kind,data) values ($1,'tracking',jsonb_build_object('offerId',$2::text,'transferred',true,'credited',false))",
      [member, rows[0].id],
    )
    const remind = async () =>
      (await asRole('service_role', (tx) => tx.query('select public.monitor_due_reminders() as added')))
        .rows
    expect(await remind()).toEqual([{ added: 2 }])
    expect(await remind()).toEqual([{ added: 0 }])
    await expect(
      asRole('authenticated', (tx) => tx.query('select public.monitor_due_reminders()')),
    ).rejects.toMatchObject({ code: '42501' })
    const notices = await asRole('authenticated', (tx) =>
      tx.query<{ event: string }>(
        "select data->>'eventType' as event from public.records where kind = 'notice' order by event",
      ),
    )
    expect(notices.rows).toEqual([{ event: 'credit_due' }, { event: 'wallet_expiry' }])
    expect(
      (await db.query('select id from public.monitor_telegram_outbox where owner_id = $1', [member]))
        .rows,
    ).toEqual([])
  })
})
