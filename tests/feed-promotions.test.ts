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
