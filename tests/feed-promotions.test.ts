import { expect, it } from 'vitest'
import { parseRecentPromotions } from '../supabase/functions/monitor/feeds'

it('seleciona anúncios recentes do RSS sem tratar notícias e itens sem data como promoções', () => {
  const now = Date.parse('2027-01-01T18:00:00Z')
  const samples = [
    ['Transferência com 50% de bônus', 'Promoções', '2027-01-01T12:00:00Z'],
    ['Voos a partir de R$ 550', 'Passagens Aéreas', '2026-12-31T23:00:00Z'],
    ['Voo chega ao aeroporto reformado', 'Notícias', '2027-01-01T12:30:00Z'],
    ['Oferta de passagens patrocinada', 'Publicidade', '2027-01-01T13:00:00Z'],
    ['Oferta de passagens antiga', 'Promoções', '2026-12-24T18:00:00Z'],
    ['Oferta de passagens sem data', 'Promoções', ''],
    ['Oferta de passagens futura', 'Promoções', '2027-01-02T18:00:00Z'],
  ]
  const xml =
    '<rss><channel>' +
    samples
      .map(
        ([title, type, date]) =>
          '<item><title>' +
          title +
          '</title><category>' +
          type +
          '</category><pubDate>' +
          date +
          '</pubDate></item>',
      )
      .join('') +
    '</channel></rss>'
  expect(parseRecentPromotions(xml, now).map(({ entry }) => entry.title)).toEqual([
    'Transferência com 50% de bônus',
    'Voos a partir de R$ 550',
  ])
})

import { feedEvidence } from '../supabase/functions/monitor/feeds'
import { canonicalUrl, parseCandidate } from '../supabase/functions/_shared/monitor-import'

const source = { name: 'Teste', hosts: ['exemplo.org'], kind: 'editorial' as const }
const item = {
  externalId: 'id',
  receivedAt: '2027-01-01T01:00:00Z',
  title: 'Trecho para Orlando a partir de 35 mil milhas LATAM Pass + taxas',
  url: 'https://exemplo.org/trecho-para-orlando-35-mil-milhas-latam-pass/?utm=x#tracking',
}

it('preserva o artigo público, a rota e o valor preciso do resumo sem criar uma cotação', () => {
  const evidence = feedEvidence(
    '<p>Bilhetes entre São Paulo (GRU) e Orlando (MCO). A partir de 35.480 milhas LATAM Pass + taxas.</p><p>O post <a href="https://exemplo.org/">' +
      item.title +
      '</a></p>',
  )
  expect(parseCandidate({ ...item, evidence }, source, true)).toMatchObject({
    url: item.url.split('?')[0],
    category: 'redemption',
    points: 35480,
    program: 'LATAM Pass',
    kind: 'editorial',
    origin: 'GRU',
    destination: 'MCO',
    unit: 'from',
    feesIncluded: false,
    review: true,
  })
  expect(parseCandidate(item, source, true).points).toBe(35000)
  expect(parseCandidate({ ...item, title: 'Voe por 35,5 mil pontos' }, source, true).points).toBe(35500)
  for (const title of [
    'Acumule 35 mil pontos no cartão',
    'Passagens por 30.000 milhas ou 40.000 milhas',
    'Compre 35 mil pontos',
  ]) {
    expect(parseCandidate({ ...item, title }, source, true).points).toBeUndefined()
  }
})

it('não libera URLs privadas ou de domínios estranhos ao processar artigos', () => {
  expect(parseCandidate(item, source).url).toBeUndefined()
  for (const url of [
    'https://exemplo.org/' + '01abc'.repeat(9),
    'https://exemplo.org/%2Fabc',
    'https://exemplo.org:8080/a',
    'https://user@exemplo.org/',
    'https://exemplo.org.evil.com/promo',
  ]) {
    expect(canonicalUrl(url, source.hosts, true)).toBeUndefined()
  }
})
