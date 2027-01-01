import { createHmac } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { expect, it } from 'vitest'
import { verifyMailSignature } from '../supabase/functions/_shared/monitor-security'

const script = readFileSync(
  new URL('../integrations/apps-script/ProjectMilhas.gs', import.meta.url),
  'utf8',
)
const secret = 'segredo-sintetico-para-fixture-do-canal'

type Ingest = { payload: string; headers: Record<string, string> }

it('o Apps Script envia apenas o lote normalizado, assina e só marca a mensagem após o aceite', async () => {
  const modifications: string[] = []
  const requests: Ingest[] = []
  const config = {
    INGEST_URL: 'https://project-test.supabase.co/functions/v1/ingest-email',
    INGEST_CHANNEL: 'caixa-teste',
    INGEST_SECRET: secret,
    INGEST_SENDERS: JSON.stringify({
      'boletim@example.com': { hosts: ['example.com'], pathPrefixes: ['/ofertas/'] },
    }),
  }
  const fixture = [
    'De GRU para REC. Válida até 03/01/2027.',
    'Passagens a partir de R$ 1.250,90 por pessoa.',
    'https://example.com/ofertas/verao?identificador=privado',
    'Mensagem interna que permanece na caixa',
  ].join(' ')
  const context = {
    Gmail: {
      Users: {
        Labels: {
          list: () => ({
            labels: [
              { name: 'Milhas-coletar', id: 'input' },
              { name: 'Milhas-importado', id: 'done' },
              { name: 'Milhas-revisar-origem', id: 'held' },
            ],
          }),
        },
        Messages: {
          list: () => ({ messages: [{ id: 'fixture-01' }] }),
          get: () => ({
            id: 'fixture-01',
            sizeEstimate: 1000,
            internalDate: Date.now(),
            payload: {
              mimeType: 'text/plain',
              body: { data: Buffer.from(fixture).toString('base64url'), size: fixture.length },
              headers: [
                { name: 'From', value: 'Fonte <boletim@example.com>' },
                { name: 'Subject', value: 'Passagens de teste' },
              ],
            },
          }),
          modify: (_: unknown, _holder: string, id: string) => modifications.push(id),
        },
      },
    },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => undefined }) },
    PropertiesService: { getScriptProperties: () => ({ getProperties: () => config }) },
    UrlFetchApp: {
      fetch: (_: string, options: Ingest) => {
        requests.push(options)
        const status = requests.length === 1 ? 'retry' : 'imported'
        return {
          getResponseCode: () => 200,
          getContentText: () => JSON.stringify({ items: [{ id: 'fixture-01', status }] }),
        }
      },
    },
    Utilities: {
      Charset: { UTF_8: 'UTF-8' },
      computeHmacSha256Signature: (text: string, key: string) => [
        ...createHmac('sha256', key).update(text).digest(),
      ],
      base64DecodeWebSafe: (data: string) => Buffer.from(data, 'base64url'),
      newBlob: (bytes: Buffer) => ({ getDataAsString: () => bytes.toString('utf8') }),
    },
  }
  runInNewContext(script + '\nimportMilhasMail()', context)
  expect(modifications).toEqual([])
  runInNewContext(script + '\nimportMilhasMail()', context)
  expect(modifications).toEqual(['fixture-01'])
  expect(JSON.parse(requests[0].payload).items[0]).toMatchObject({
    sender: 'boletim@example.com',
    subject: 'Passagens de teste',
    url: 'https://example.com/ofertas/verao',
  })
  expect(requests[0].payload).not.toContain('Mensagem interna')
  expect(requests[0].payload).not.toContain('identificador')
  await expect(
    verifyMailSignature(
      secret,
      config.INGEST_CHANNEL,
      requests[0].headers['x-milhas-time'],
      requests[0].headers['x-milhas-signature'],
      requests[0].payload,
    ),
  ).resolves.toBe(true)
})
