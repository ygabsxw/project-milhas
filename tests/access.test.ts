import { readFileSync } from 'node:fs'
import { PGlite, type Transaction } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const admin = 'e1ec7419-ff1e-4dd2-93e9-92545f7c1180'
const member = 'e3ac2d7a-cf94-457b-9b29-dbfa229cc2c5'
const other = '7ca4f578-d422-4733-a7dd-7106f7c17b21'
const outsider = '00ec11ff-6500-4f80-9512-5b79f11ca490'
const invitee = 'cf0f5540-b6c0-422b-baff-99462d231b52'
const family = 'e64c5ca5-c6a1-4aa0-bfb8-eec1fe435302'
const otherFamily = 'e64c5ca5-c6a1-4aa0-bfb8-eec1fe435303'
const trip = '1240c124-c998-4f65-9992-b593c35956d1'
const sharedTrip = '1240c124-c998-4f65-9992-b593c35956d2'
const wallet = '1240c124-c998-4f65-9992-b593c35956d3'
const note = '1240c124-c998-4f65-9992-b593c35956d4'
const offer = '1240c124-c998-4f65-9992-b593c35956d5'
const notice = '1240c124-c998-4f65-9992-b593c35956d6'

const db = new PGlite()
const offerData = {
  title: 'Oferta sintética',
  source: 'Fixture',
  kind: 'quote',
  freshness: 'manual',
  category: 'flight',
  observedAt: '2027-01-01T12:00:00.000Z',
  url: 'https://example.com/regulamento?abc=1',
  price: 50000,
}

// Emula apenas as identidades fornecidas pelo Supabase. Políticas, funções e
// permissões são as da migração real, executadas pelo PostgreSQL do PGlite.
const authFixture = `
  create role anon;
  create role authenticated;
  create role service_role bypassrls;
  create schema auth;
  grant usage on schema auth to anon, authenticated, service_role;
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
  $$;
  create table auth.users (
    id uuid primary key,
    email text,
    email_confirmed_at timestamptz,
    is_anonymous boolean not null default false,
    raw_user_meta_data jsonb
  );
`

async function asUser<T>(userId: string | null, run: (tx: Transaction) => Promise<T>) {
  return db.transaction(async (tx) => {
    await tx.exec(userId ? 'set local role authenticated' : 'set local role anon')
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [userId ?? ''])
    return run(tx)
  })
}

async function readIds(userId: string) {
  return asUser(userId, async (tx) => {
    const { rows } = await tx.query<{ id: string }>('select id from public.records order by id')
    return rows.map(({ id }) => id)
  })
}

beforeAll(async () => {
  await db.exec(authFixture)
  await db.exec(
    readFileSync(new URL('../supabase/migrations/001_foundation.sql', import.meta.url), 'utf8'),
  )
  await db.query(
    `
    insert into auth.users (id, email, email_confirmed_at) values
      ($1,'admin@example.com',now()), ($2,'member@example.com',now()), ($3,'other@example.com',now()),
      ($4,'outsider@example.com',now()), ($5,'invitee@example.com',now())
  `,
    [admin, member, other, outsider, invitee],
  )
  await db.query(`insert into public.families (id, name) values ($1,'Família A'), ($2,'Família B')`, [
    family,
    otherFamily,
  ])
  await db.query(
    `
    insert into public.family_members (user_id, family_id, role, display_name)
    values ($1,$4,'admin','Ana'), ($2,$4,'member','Bia'), ($3,$5,'admin','Cris')
  `,
    [admin, member, other, family, otherFamily],
  )
  await db.query(
    `
    insert into public.records (id, owner_id, kind, data)
    values ($1,$4,'trip','{"name":"Viagem privada","status":"planned"}'),
      ($2,$4,'trip',jsonb_build_object('name','Viagem compartilhada','status','planned','members',jsonb_build_array($5::text))),
      ($3,$5::text::uuid,'wallet','{"program":"Smiles","points":500}')
  `,
    [trip, sharedTrip, wallet, admin, member],
  )
  await db.query(
    `insert into public.records (id, owner_id, kind, data, trip_id) values ($1,$2,'note','{"text":"Opção salva"}',$3)`,
    [note, member, sharedTrip],
  )
  await db.query(`insert into public.records (id, owner_id, kind, data) values ($1,$2,'offer',$3)`, [
    offer,
    admin,
    JSON.stringify(offerData),
  ])
  await db.transaction(async (tx) => {
    await tx.exec('set local role service_role')
    await tx.query(`insert into public.records (id, owner_id, kind, data) values ($1,$2,'notice',$3)`, [
      notice,
      member,
      JSON.stringify({ title: 'Nova promoção', readAt: null }),
    ])
  })
}, 20_000)

afterAll(async () => {
  await db.close()
})

describe('Acesso aos dados familiares', () => {
  it('restringe registros privados, viagens compartilhadas, notificações e lista de membros', async () => {
    expect(await readIds(admin)).toEqual([trip, sharedTrip, note, offer])
    expect(await readIds(member)).toEqual([sharedTrip, wallet, note, notice])
    expect(await readIds(other)).toEqual([])
    expect(await readIds(outsider)).toEqual([])
    await expect(asUser(null, (tx) => tx.query('select * from public.records'))).rejects.toMatchObject({
      code: '42501',
    })
    const roster = await asUser(admin, (tx) =>
      tx.query<{ user_id: string }>('select user_id from public.family_members order by display_name'),
    )
    expect(roster.rows.map((r) => r.user_id)).toEqual([admin, member])
  })

  it('autoriza edição pelo titular, bloqueia alterar escopo e compartilhar fora da família', async () => {
    const edit = await asUser(member, (tx) =>
      tx.query(`update public.records set data = '{"program":"Smiles","points":1000}' where id = $1`, [
        wallet,
      ]),
    )
    expect(edit.affectedRows).toBe(1)
    const outsideEdit = await asUser(admin, (tx) =>
      tx.query(`update public.records set data = '{"program":"Azul","points":0}' where id = $1`, [
        wallet,
      ]),
    )
    expect(outsideEdit.affectedRows).toBe(0)
    await expect(
      asUser(member, (tx) =>
        tx.query(`update public.records set owner_id = $1 where id = $2`, [admin, wallet]),
      ),
    ).rejects.toMatchObject({ code: '42501' })
    await expect(
      asUser(admin, (tx) =>
        tx.query(
          `update public.records set data = jsonb_set(data, '{members}', jsonb_build_array($1::text)) where id = $2`,
          [other, trip],
        ),
      ),
    ).rejects.toMatchObject({ code: '42501' })
    await expect(
      asUser(member, (tx) =>
        tx.query(
          `insert into public.records (kind,data,trip_id) values ('note','{"text":"Sem permissão"}',$1)`,
          [trip],
        ),
      ),
    ).rejects.toMatchObject({ code: '42501' })
    await expect(
      asUser(outsider, (tx) =>
        tx.query(
          `insert into public.records (kind,data) values ('wallet','{"program":"Smiles","points":1}')`,
        ),
      ),
    ).rejects.toMatchObject({ code: '42501' })
  })

  it('mantém histórico privado e cria versão apenas quando os dados mudam', async () => {
    await asUser(admin, (tx) => tx.query('update public.records set data = data where id = $1', [offer]))
    await asUser(admin, (tx) =>
      tx.query(`update public.records set data = jsonb_set(data, '{price}', '42000') where id = $1`, [
        offer,
      ]),
    )
    const versions = await asUser(admin, (tx) =>
      tx.query<{ version: number; price: string }>(
        `select version, data ->> 'price' as price from public.offer_versions where record_id = $1 order by version`,
        [offer],
      ),
    )
    expect(versions.rows).toEqual([
      { version: 1, price: '50000' },
      { version: 2, price: '42000' },
    ])
    const hidden = await asUser(member, (tx) =>
      tx.query('select * from public.offer_versions where record_id = $1', [offer]),
    )
    expect(hidden.rows).toEqual([])
  })

  it('valida valores, links e criação de notificações no banco', async () => {
    await expect(
      asUser(member, (tx) =>
        tx.query(`update public.records set data = '{"program":"Smiles","points":15.5}' where id = $1`, [
          wallet,
        ]),
      ),
    ).rejects.toMatchObject({ code: '22023' })
    await expect(
      asUser(admin, (tx) =>
        tx.query(
          `update public.records set data = jsonb_set(data, '{url}', '"javascript:alert(1)"') where id = $1`,
          [offer],
        ),
      ),
    ).rejects.toMatchObject({ code: '22023' })
    await expect(
      asUser(member, (tx) =>
        tx.query(
          `insert into public.records (kind,data) values ('notice','{"title":"Uma notificação"}')`,
        ),
      ),
    ).rejects.toMatchObject({ code: '42501' })
    const markRead = (userId: string) =>
      asUser(userId, (tx) =>
        tx.query<{ ok: boolean }>('select public.mark_notice_read($1) as ok', [notice]),
      )
    expect((await markRead(admin)).rows).toEqual([{ ok: false }])
    expect((await markRead(member)).rows).toEqual([{ ok: true }])
    expect((await markRead(member)).rows).toEqual([{ ok: true }])
    const row = await asUser(member, (tx) =>
      tx.query<{ read_at: string }>(
        `select data ->> 'readAt' as read_at from public.records where id = $1`,
        [notice],
      ),
    )
    expect(Date.parse(row.rows[0].read_at)).toBeGreaterThan(0)
  })

  it('exige administrador, vincula convite ao e-mail confirmado e aplica revogação à sessão atual', async () => {
    await expect(
      asUser(member, (tx) => tx.query("select public.create_invite('invitee@example.com')")),
    ).rejects.toMatchObject({ code: '42501' })
    const create = (email: string) =>
      asUser(admin, async (tx) => {
        const { rows } = await tx.query<{ token: string }>('select public.create_invite($1) as token', [
          email,
        ])
        return rows[0].token
      })
    const accept = (userId: string, token: string) =>
      asUser(userId, async (tx) => {
        const { rows } = await tx.query<{ accepted: boolean }>(
          'select public.accept_invite($1) as accepted',
          [token],
        )
        return rows[0].accepted
      })
    const expired = await create('invitee@example.com')
    await db.exec("update milhas_private.invites set expires_at = now() - interval '1 minute'")
    expect(await accept(invitee, expired)).toBe(false)

    const old = await create('invitee@example.com')
    const current = await create(' INVITEE@example.com ')
    expect(await accept(invitee, old)).toBe(false)
    expect(await accept(outsider, current)).toBe(false)
    expect(await accept(invitee, current)).toBe(true)
    expect(await accept(invitee, current)).toBe(false)

    const pending = await create('member@example.com')
    const revoked = await asUser(admin, (tx) =>
      tx.query<{ ok: boolean }>('select public.revoke_member($1) as ok', [member]),
    )
    expect(revoked.rows).toEqual([{ ok: true }])
    expect(await accept(member, pending)).toBe(false)
    expect(await readIds(member)).toEqual([])
    expect(await readIds(admin)).toContain(note)
    const canUseApis = await asUser(member, (tx) =>
      tx.query<{ ok: boolean }>('select public.is_active_member() as ok'),
    )
    expect(canUseApis.rows).toEqual([{ ok: false }])
  })
})
