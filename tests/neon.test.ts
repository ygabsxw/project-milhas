import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { neonDatabase } from '../integrations/neon/database'
import { neonIdentitySql, neonWorkerSql, readNeonMigrations } from '../integrations/neon/migrate'
import { importItem } from '../supabase/functions/_shared/monitor-db'

const postgres = new PGlite()
const adminId = 'e1ec7419-ff1e-4dd2-93e9-92545f7c1180'
const memberId = 'e3ac2d7a-cf94-457b-9b29-dbfa229cc2c5'
const unverifiedId = '4100e319-7a03-4da4-9b28-7ab49b856320'
const familyId = 'e64c5ca5-c6a1-4aa0-bfb8-eec1fe435302'

beforeAll(async () => {
  await postgres.exec(`
    create role authenticated;
    create role anonymous;
    create schema auth;
    create function auth.user_id() returns text language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')
    $$;
    create schema neon_auth;
    create table neon_auth."user" (id uuid primary key, email text, name text, "emailVerified" boolean, banned boolean default false);
    create table neon_auth.account ("userId" uuid, "providerId" text);
  `)
  for (const migration of [neonIdentitySql, ...readNeonMigrations(), neonWorkerSql])
    await postgres.exec(migration)
  await postgres.query(
    "insert into neon_auth.\"user\" values ($1,'admin@example.com','Admin',true,false), ($2,'member@example.com','Familiar',true,false), ($3,'unverified@example.com','Nova conta',false,false)",
    [adminId, memberId, unverifiedId],
  )
  await postgres.query("insert into neon_auth.account values ($1,'google'), ($2,'credential')", [
    adminId,
    memberId,
  ])
  await postgres.query("insert into public.families (id, name) values ($1, 'Família teste')", [familyId])
  await postgres.query("insert into public.family_members values ($1,$2,'admin','Admin',true)", [
    adminId,
    familyId,
  ])
})

afterAll(async () => postgres.close())

it('abre um espaço privado para e-mail verificado sem convites e preserva revogações', async () => {
  await postgres.transaction(async (tx) => {
    await tx.exec('set local role authenticated')
    const asUser = (id: string) => tx.query("select set_config('request.jwt.claim.sub', $1, true)", [id])
    const openWorkspace = async () =>
      (await tx.query<{ ok: boolean }>('select public.ensure_workspace() as ok')).rows[0].ok
    await asUser(adminId)
    expect(await openWorkspace()).toBe(true)
    await tx.exec(
      `insert into public.records(kind,data) values ('wallet','{"program":"Smiles","points":500}')`,
    )
    expect((await tx.query('select id from public.records')).rows).toHaveLength(1)
    expect((await tx.query("select has_schema_privilege('auth', 'USAGE') as allowed")).rows).toEqual([
      { allowed: false },
    ])
    await asUser(unverifiedId)
    expect(await openWorkspace()).toBe(false)
    await asUser(memberId)
    expect((await tx.query('select * from public.avoa_session()')).rows).toEqual([
      { user_id: memberId, active: false, admin: false },
    ])
    expect(await openWorkspace()).toBe(true)
    const before = (await tx.query('select family_id from public.family_members')).rows
    expect(before).not.toContainEqual({ family_id: familyId })
    expect(await openWorkspace()).toBe(true)
    expect((await tx.query('select family_id from public.family_members')).rows).toEqual(before)
    expect((await tx.query('select id from public.records')).rows).toHaveLength(0)
    expect(
      (
        await tx.query(
          `select has_function_privilege('public.accept_invite(text)', 'EXECUTE') as allowed`,
        )
      ).rows,
    ).toEqual([{ allowed: false }])
    await tx.exec('reset role')
    await tx.query('update public.family_members set active = false where user_id = $1', [memberId])
    await tx.exec('set local role authenticated')
    expect(await openWorkspace()).toBe(false)
  })
})

it('executa o fluxo SQL de automação com permissões restritas e valores parametrizados', async () => {
  const db = neonDatabase((query, values) =>
    postgres.transaction(async (tx) => {
      await tx.exec('set local role avoa_worker')
      return (await tx.query<Record<string, unknown>>(query, values)).rows
    }),
  )
  const owner = await db.from('family_members').select('user_id').eq('user_id', adminId).maybeSingle()
  expect(owner).toMatchObject({ data: { user_id: adminId }, error: null })
  const literal = "Falha'; select current_user --"
  expect(
    (
      await db.from('monitor_source_state').upsert({
        owner_id: adminId,
        source_key: 'feed:test',
        name: literal,
      })
    ).error,
  ).toBeNull()
  const result = await db
    .from('monitor_source_state')
    .select('name', { count: 'exact' })
    .eq('owner_id', adminId)
    .limit(1)
  expect(result).toMatchObject({ data: [{ name: literal }], count: 1, error: null })
  expect((await db.rpc('monitor_housekeeping')).error).toBeNull()
  expect((await db.rpc('monitor_claim_matches')).data).toEqual([])
  const item = {
    externalId: 'feed-item',
    url: 'https://example.com/ofertas/milhas',
    title: 'Transferência com 50% de bônus',
    evidence: '50% de bônus',
    receivedAt: new Date().toISOString(),
  }
  const policy = { name: 'Fonte teste', kind: 'editorial' as const, hosts: ['example.com'] }
  expect(await importItem(db, adminId, 'feed:test', item, policy)).toBe('review')
  expect(await importItem(db, adminId, 'feed:test', item, policy)).toBe('duplicate')
  expect(await db.from('records').select('id').eq('kind', 'offer')).toMatchObject({
    data: [expect.objectContaining({ id: expect.any(String) })],
    error: null,
  })
  expect((await db.rpc('create_invite', { invited_email: 'maliciosa@example.com' })).error).toBeTruthy()
  await expect(
    postgres.transaction(async (tx) => {
      await tx.exec('set local role avoa_worker')
      await tx.exec('select email from neon_auth."user"')
    }),
  ).rejects.toThrow(/permission denied/)
})
