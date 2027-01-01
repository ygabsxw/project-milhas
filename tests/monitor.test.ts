import { createHmac } from 'node:crypto'
import { sendTelegramNotice } from '../supabase/functions/_shared/telegram-delivery'
import { describe, expect, it } from 'vitest'
import { matchesAlert, telegramDeliveryAt } from '../supabase/functions/_shared/alert-match'
import {
  canonicalUrl,
  parseCandidate,
  type SourcePolicy,
} from '../supabase/functions/_shared/monitor-import'
import { readBody, verifyMailSignature } from '../supabase/functions/_shared/monitor-security'
import type { AlertRule, Offer } from '../supabase/functions/_shared/model'

const now = new Date('2027-01-01T13:00:00.000Z')
const rule: AlertRule = {
  name: 'Passagens para Recife',
  origin: 'GRU',
  destination: 'REC',
  mode: 'immediate',
  telegram: true,
}
const offer: Offer = {
  title: 'Cotação de teste',
  category: 'flight',
  source: 'Fixture',
  kind: 'quote',
  freshness: 'manual',
  observedAt: now.toISOString(),
  expiresAt: '2027-01-02T14:00:00.000Z',
  origin: 'GRU',
  destination: 'REC',
  depart: '2027-08-01',
  back: '2027-08-07',
  unit: 'total',
  currency: 'BRL',
  price: 210_000,
  feesIncluded: false,
  fees: 3000,
  extras: 2000,
  seats: 4,
  adults: 4,
  children: 0,
  infants: 0,
  cabin: 'economy',
  bags: 1,
  complete: true,
}
const policy: SourcePolicy = {
  name: 'Anúncios de teste',
  kind: 'announcement',
  category: 'flight',
  timezone: 'America/Sao_Paulo',
  hosts: ['example.com'],
}

describe('Ingestão autorizada de campanhas', () => {
  it('preserva a diferença entre preço anunciado e total e converte a validade local', () => {
    const result = parseCandidate(
      {
        externalId: 'demo-1',
        title: 'Passagens a partir de R$ 1.250,90',
        evidence: 'Válida até 03/01/2027 • de GRU para REC',
        url: 'https://example.com/ofertas/verao?tracking=uma-chave#abc',
        receivedAt: now.toISOString(),
      },
      policy,
    )
    expect(result).toMatchObject({
      category: 'flight',
      freshness: 'announced',
      unit: 'from',
      price: 125090,
      currency: 'BRL',
      url: 'https://example.com/ofertas/verao',
      origin: 'GRU',
      destination: 'REC',
      review: false,
      expiresAt: '2027-01-04T03:00:00.000Z',
    })
    expect(result.seats).toBeUndefined()
  })

  it('mantém notícias sem prazo em revisão e rejeita links que não pertencem ao canal', () => {
    const result = parseCandidate(
      {
        externalId: 'demo-2',
        title: 'Compre pontos com até 80% de bônus',
        receivedAt: now.toISOString(),
        url: 'https://example.com.evil.test/oportunidade',
        evidence: 'contato anonimo@example.com CPF 000.000.000-00',
      },
      { ...policy, category: undefined },
    )
    expect(result).toMatchObject({ category: 'purchase', review: true })
    expect(result.url).toBeUndefined()
    expect(result.expiresAt).toBeUndefined()
    expect(result.bonusBps).toBeUndefined()
    expect(result.details).not.toContain('@')
    expect(canonicalUrl('https://example.com@127.0.0.1/regulamento', policy.hosts)).toBeUndefined()
    expect(
      canonicalUrl('https://example.com/private/04bf435c-7618-467a-a8d5-a56f12cb10db', policy.hosts),
    ).toBeUndefined()
  })

  it('verifica a assinatura do corpo, vincula o canal e rejeita timestamps antigos', async () => {
    const body = JSON.stringify({ items: [] })
    const timestamp = String(now.getTime())
    const secret = 'segredo-sintetico-com-mais-de-32-caracteres'
    const sig = createHmac('sha256', secret).update(['teste', timestamp, body].join('.')).digest('hex')
    expect(await verifyMailSignature(secret, 'teste', timestamp, sig, body, +now)).toBe(true)
    expect(await verifyMailSignature(secret, 'outro', timestamp, sig, body, +now)).toBe(false)
    expect(await verifyMailSignature(secret, 'teste', timestamp, sig, body + ' ', +now)).toBe(false)
    expect(await verifyMailSignature(secret, 'teste', timestamp, sig, body, +now + 301_000)).toBe(false)
    await expect(
      readBody(new Request('https://example.com', { method: 'POST', body: 'áéí' }), 4),
    ).rejects.toThrow('invalid_body')
  })
})

describe('Correspondência dos alertas', () => {
  it('exige custo completo em reais e quantidade verificada para uma viagem', () => {
    const target = { ...rule, maxPrice: 215_000, minSeats: 4, tripId: 'test' }
    const context = {
      now,
      trip: {
        status: 'planned',
        origin: 'GRU',
        destination: 'REC',
        passengers: 4,
        cabin: 'economy',
        bags: 1,
      } as const,
    }
    expect(matchesAlert(target, offer, context)).toBe(true)
    expect(matchesAlert({ ...target, maxPrice: 214_999 }, offer, context)).toBe(false)
    for (const partial of [
      { currency: 'USD' },
      { fees: undefined },
      { extras: undefined },
      { unit: 'from' as const },
      { seats: 1 },
      { adults: 1 },
      { adults: 5 },
      { infants: undefined },
      { complete: false },
      { review: true },
      { expiresAt: now.toISOString() },
    ])
      expect(matchesAlert(target, { ...offer, ...partial }, context)).toBe(false)
    expect(
      matchesAlert(target, offer, { ...context, trip: { ...context.trip, status: 'booked' } }),
    ).toBe(false)
  })

  it('considera a faixa de bônus apenas com perfil e inscrição compatíveis', () => {
    const target = {
      ...rule,
      origin: undefined,
      destination: undefined,
      program: 'Smiles',
      minBonusBps: 7000,
    }
    const promo: Offer = {
      ...offer,
      kind: 'announcement',
      category: 'transfer',
      program: 'Smiles',
      requiresRegistration: true,
      tiers: [{ club: 'Smiles', bonusBps: 8000 }],
    }
    expect(matchesAlert(target, promo, { now, registered: true, profile: { clubs: ['Smiles'] } })).toBe(
      true,
    )
    expect(matchesAlert(target, promo, { now, profile: { clubs: ['Smiles'] } })).toBe(false)
    expect(
      matchesAlert(
        target,
        { ...promo, requiresRegistration: undefined },
        { now, profile: { clubs: ['Smiles'] } },
      ),
    ).toBe(false)
    expect(matchesAlert(target, promo, { now, registered: true, profile: { clubs: ['Livelo'] } })).toBe(
      false,
    )
    expect(
      matchesAlert(
        target,
        { ...promo, partner: 'Esfera', excluded: ['Esfera'] },
        {
          now,
          registered: true,
          profile: { clubs: ['Smiles'] },
        },
      ),
    ).toBe(false)
  })

  it('aplica a paridade e o arredondamento antes de conferir o percentual efetivo', () => {
    const promo: Offer = {
      ...offer,
      category: 'transfer',
      points: 10,
      ratioIn: 3,
      ratioOut: 1,
      requiresRegistration: false,
      bonusBps: 5000,
      cap: 5,
      usedBonus: 0,
    }
    expect(matchesAlert({ ...rule, minBonusBps: 5000 }, promo, { now })).toBe(false)
    expect(matchesAlert({ ...rule, minBonusBps: 3333 }, promo, { now })).toBe(true)
  })

  it('usa bônus base quando aplicável e limita os pontos comprados ao teto de bônus', () => {
    const promo: Offer = {
      ...offer,
      category: 'purchase',
      program: 'Smiles',
      points: 50000,
      bonusBps: 4000,
      requiresRegistration: false,
      tiers: [{ club: 'Smiles', bonusBps: 10000 }],
      cap: 20000,
      usedBonus: 0,
    }
    expect(matchesAlert({ ...rule, minBonusBps: 4000 }, promo, { now })).toBe(true)
    expect(matchesAlert({ ...rule, minBonusBps: 4000 }, promo, { now, usedBonus: 1000 })).toBe(false)
    expect(
      matchesAlert({ ...rule, minBonusBps: 4000 }, { ...promo, usedBonus: undefined }, { now }),
    ).toBe(false)
    expect(matchesAlert({ ...rule, minBonusBps: 4001 }, promo, { now })).toBe(false)
    expect(
      matchesAlert({ ...rule, minBonusBps: 4000 }, { ...promo, bonusBps: undefined }, { now }),
    ).toBe(false)
    expect(
      matchesAlert({ ...rule, maxPerThousand: 3071 }, promo, { now, profile: { clubs: ['Smiles'] } }),
    ).toBe(true)
    expect(
      matchesAlert({ ...rule, maxPerThousand: 3070 }, promo, { now, profile: { clubs: ['Smiles'] } }),
    ).toBe(false)
    expect(matchesAlert({ ...rule, maxPerThousand: 3071 }, promo, { now, usedBonus: 5000 })).toBe(false)
  })

  it('define o próximo horário de silêncio e resumo pelo fuso do membro', () => {
    const quiet = { ...rule, quietFrom: 22, quietTo: 7 }
    expect(telegramDeliveryAt(quiet, 'America/Sao_Paulo', new Date('2027-01-02T01:05:00Z'))).toBe(
      '2027-01-02T10:00:00.000Z',
    )
    expect(telegramDeliveryAt({ ...quiet, mode: 'digest' }, 'America/Sao_Paulo', now)).toBe(
      '2027-01-02T12:00:00.000Z',
    )
    expect(telegramDeliveryAt(rule, 'America/Sao_Paulo', now)).toBe(now.toISOString())
  })
})

describe('Contrato do Telegram com respostas sintéticas', () => {
  const token = '123456:abcdefghijklmnopqrstuvwxyz_01234'

  it('envia um texto genérico para um único chat privado e confirma aceite da API', async () => {
    const fetcher: typeof fetch = async (_url, options) => {
      const message = JSON.parse(String(options?.body))
      expect(message).toMatchObject({
        chat_id: 1001,
        text: 'Há novos avisos na sua central do Project Milhas.',
        link_preview_options: { is_disabled: true },
      })
      expect(options?.redirect).toBe('error')
      return Response.json({ ok: true, result: { message_id: 1 } })
    }
    expect(await sendTelegramNotice(token, 1001, 2, fetcher)).toEqual({ status: 'sent' })
  })

  it('respeita retry_after e registra falha permanente para chat revogado', async () => {
    const limited: typeof fetch = async () =>
      Response.json({ ok: false, error_code: 429, parameters: { retry_after: 83 } }, { status: 429 })
    const revoked: typeof fetch = async () =>
      Response.json({ ok: false, error_code: 403 }, { status: 403 })
    expect(await sendTelegramNotice(token, 1001, 1, limited)).toEqual({
      status: 'failure',
      code: 'rate_limit',
      retryAfter: 83,
    })
    expect(await sendTelegramNotice(token, 1001, 1, revoked)).toEqual({
      status: 'failure',
      code: 'chat_unavailable',
      permanent: true,
    })
  })
})
