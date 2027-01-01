import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../app/store'
import { External, Field } from '../app/ui'
import { totalBrl } from '../domain/engine'
import { cents, money, num, timestamp, type Search } from '../domain/model'
import {
  awardThresholds,
  lowestObservedCash,
  matchesAwardAnnouncement,
  matchesAwardQuote,
} from '../lib/award-comparison'
import { awardSearchSources, externalSearchText, type FlightOption } from '../lib/flights'

export function AwardResults({
  search,
  flights,
  comparable,
}: {
  search: Search
  flights: FlightOption[]
  comparable: boolean
}) {
  const { rows, flash } = useApp()
  const [taxText, setTaxText] = useState('')
  const offers = rows('offer')
  const saved = comparable ? offers.filter(({ data }) => matchesAwardQuote(data, search)) : []
  const announcements = offers
    .filter(({ data }) => matchesAwardAnnouncement(data, search))
    .sort((a, b) => Date.parse(b.data.observedAt) - Date.parse(a.data.observedAt))
  const reference = comparable ? lowestObservedCash(flights, search) : undefined
  const wallets = rows('wallet').map(({ data }) => data)
  const taxes = taxText === '' ? 0 : cents(taxText)
  const price = reference?.price ?? 0
  const hasValuations = awardThresholds(wallets, price, 0).length > 0
  const thresholds = taxes == null ? [] : awardThresholds(wallets, price, taxes)

  async function copySearch() {
    try {
      await navigator.clipboard.writeText(externalSearchText(search))
      flash('Busca copiada')
    } catch {
      flash('Cópia indisponível')
    }
  }

  return (
    <section className="stack" id="resgates" tabIndex={-1} aria-labelledby="resgates-title">
      <h2 id="resgates-title">Passagens em milhas</h2>
      <p className="hint">Consulte assentos e valores atualizados no programa de fidelidade.</p>
      {saved.length ? (
        <div className="stack">
          <h3>Cotações da sua conta para esta busca</h3>
          {saved.map(({ id, data }) => {
            const cash = totalBrl(data)
            return (
              <div className="between line" key={id}>
                <div>
                  <b>
                    {num(data.points!)} milhas · {data.program}
                  </b>
                  <small>
                    {cash == null ? 'Taxas e adicionais a conferir' : `${money(cash)} em dinheiro`}
                  </small>
                  <small>
                    {data.origin} → {data.destination} · Observada em {timestamp(data.observedAt)}
                  </small>
                </div>
                <Link className="more" to={'/oferta/' + id}>
                  Ver cotação
                </Link>
              </div>
            )
          })}
        </div>
      ) : (
        <p className="hint">Nenhuma cotação da sua conta corresponde à rota, datas, cabine e grupo.</p>
      )}
      {announcements.length > 0 && (
        <div className="stack">
          <h3>Anúncios recentes para a rota</h3>
          <p className="hint">
            Os valores são anunciados. Confira as datas, os assentos e as taxas no programa.
          </p>
          {announcements.slice(0, 5).map(({ id, data }) => (
            <div className="between line" key={id}>
              <div>
                <b>
                  {data.unit === 'from' && 'A partir de '}
                  {num(data.points!)} milhas{data.feesIncluded === false && ' + taxas'}
                </b>
                <small>
                  {data.origin} → {data.destination} ·{' '}
                  {[data.program, data.source].filter(Boolean).join(' · ')}
                </small>
              </div>
              <Link className="more" to={'/oferta/' + id} aria-label={'Ver anúncio de ' + data.title}>
                Ver anúncio
              </Link>
            </div>
          ))}
        </div>
      )}
      <div className="row">
        {awardSearchSources.slice(0, 3).map(({ name, url }) => (
          <External key={name} url={url}>
            {name}
          </External>
        ))}
        <button className="more" type="button" onClick={copySearch}>
          Copiar rota e datas
        </button>
      </div>
      <details>
        <summary>Mais programas e buscadores</summary>
        <div className="row">
          {awardSearchSources.slice(3).map(({ name, url }) => (
            <External key={name} url={url}>
              {name}
            </External>
          ))}
        </div>
      </details>
      {reference &&
        (hasValuations ? (
          <details>
            <summary>Calcular ponto de equilíbrio</summary>
            <div className="stack">
              <p>
                Referência em dinheiro de {money(reference.price)} para {reference.origin} →{' '}
                {reference.destination}. O cálculo usa esse preço observado e a avaliação do milheiro da
                sua carteira.
              </p>
              <Field
                label="Taxas e adicionais do resgate (R$)"
                inputMode="decimal"
                value={taxText}
                onChange={(event) => setTaxText(event.target.value)}
              />
              <p className="hint">
                {taxText === '' && 'Deixe em branco para calcular antes das taxas. '}
                Compare com as milhas cobradas pelo programa para a mesma viagem.
              </p>
              {taxes == null ? (
                <p role="status">Informe um valor em reais com até duas casas decimais.</p>
              ) : thresholds.length ? (
                <ul>
                  {thresholds.map(({ program, valuation, points }) => (
                    <li key={`${program}-${valuation}`}>
                      <b>{program}</b> · Até {num(points)} milhas ao valor de {money(valuation)} por mil
                    </li>
                  ))}
                </ul>
              ) : (
                <p>O valor em dinheiro do resgate já alcança o preço observado.</p>
              )}
            </div>
          </details>
        ) : (
          <Link className="more" to="/familia/carteira">
            Definir o valor do milheiro para comparar
          </Link>
        ))}
    </section>
  )
}
