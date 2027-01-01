import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../app/store'
import { Select } from '../app/ui'
import { onRoute, perThousand, separateLegs, type Strategy } from '../domain/engine'
import { dateRange, money, num, type Row, type Search } from '../domain/model'

type Candidate = { r: Row<'offer'>; plan: Strategy }
export function comparable(a: Candidate, b: Candidate) {
  const one = a.r.data,
    two = b.r.data
  return (
    !a.plan.reasons.length &&
    !b.plan.reasons.length &&
    one.bags === two.bags &&
    one.stops === two.stops &&
    one.origin === two.origin &&
    one.destination === two.destination &&
    one.depart === two.depart &&
    one.back === two.back
  )
}
export function Comparison({ options }: { options: Candidate[] }) {
  const [selected, set] = useState(['', ''])
  const a = options.find((c) => c.r.id === selected[0]) ?? options[0]
  const b = options.find((c) => c.r.id === selected[1] && c !== a) ?? options.find((c) => c !== a)!
  const ok = comparable(a, b)
  const delta = ok ? a.plan.equivalent! - b.plan.equivalent! : undefined
  const award = a.r.data.points ? a : b,
    cash = award === a ? b : a
  const equilibrium =
    ok && !cash.r.data.points && award.r.data.points
      ? perThousand(cash.plan.cash! - award.plan.cash!, award.r.data.points)
      : undefined
  return (
    <details className="panel compare">
      <summary>Comparar lado a lado</summary>
      <div className="compare-cols">
        {[a, b].map(({ r, plan }, idx) => (
          <div key={idx} className="stack">
            <Select
              label={idx ? 'Opção B' : 'Opção A'}
              value={r.id}
              options={Object.fromEntries(
                options
                  .filter((c) => !idx || c !== a)
                  .map(({ r }) => [
                    r.id,
                    [r.data.airline || r.data.source, r.data.departureTime, r.data.program]
                      .filter(Boolean)
                      .join(' · '),
                  ]),
              )}
              onChange={(e) => {
                const next = [a.r.id, b.r.id]
                next[idx] = e.target.value
                set(next)
              }}
            />
            <small>
              {r.data.origin} → {r.data.destination} · {dateRange(r.data)}
            </small>
            <div>
              <small>Desembolso</small>
              <strong>{money(plan.cash)}</strong>
            </div>
            <div>
              <small>Pontos</small>
              {r.data.points
                ? num(r.data.points) + ' · ' + (r.data.program ?? 'A confirmar')
                : 'Sem pontos'}
            </div>
            <div>
              <small>Custo equivalente</small>
              <strong>{money(plan.equivalent)}</strong>
            </div>
            <small>
              {r.data.bags ?? '?'} malas · {r.data.stops ?? '?'} escalas · {r.data.duration ?? '?'} min
            </small>
          </div>
        ))}
      </div>
      <p>
        {delta == null
          ? 'Condições diferentes ou incompletas. Confira os detalhes antes de escolher.'
          : delta === 0
            ? 'Mesmo custo equivalente.'
            : 'A opção ' +
              (delta < 0 ? 'A' : 'B') +
              ' custa ' +
              money(Math.abs(delta)) +
              ' a menos com a sua avaliação dos pontos.'}
      </p>
      {equilibrium != null && (
        <small>
          O resgate rende {money(equilibrium)} por mil pontos, já descontada a parte em dinheiro.
        </small>
      )}
    </details>
  )
}
export function Separate({ s }: { s: Search }) {
  const { rows, profile } = useApp()
  const [approved, set] = useState(false)
  if (!s.back || !s.destinations.length) return null
  const offers = rows('offer')
  const out = offers.filter((r) => onRoute(r.data, { ...s, back: undefined }))
  const back = offers.filter((r) =>
    onRoute(r.data, {
      ...s,
      origins: s.destinations,
      destinations: s.origins,
      depart: s.back!,
      back: undefined,
    }),
  )
  if (!out.length || !back.length) return null
  const wallets = rows('wallet').map((r) => r.data)
  const plans = approved
    ? out
        .flatMap((a) =>
          back.flatMap((b) => {
            const cost = separateLegs(a.data, b.data, s, wallets, profile, approved)
            return cost ? [{ a, b, ...cost }] : []
          }),
        )
        .sort((a, b) => a.equivalent - b.equivalent)
    : []
  return (
    <div className="panel stack">
      <label>
        <input type="checkbox" checked={approved} onChange={(e) => set(e.target.checked)} />
        Considerar ida e volta em reservas separadas
      </label>
      {approved && (
        <>
          <p>
            Simulações com cotações avulsas, sem os filtros da lista. Confirme os dois bilhetes e suas
            regras antes de emitir. Uma compra não garante a outra.
          </p>
          {!plans.length && (
            <small>Nenhum par com saldo, custos, grupo e disponibilidade confirmados.</small>
          )}
          {plans.slice(0, 5).map(({ a, b, equivalent, cash }) => (
            <div key={a.id + b.id} className="row">
              <Link className="more" to={'/oferta/' + a.id}>
                Ida · {a.data.source}
              </Link>
              <Link className="more" to={'/oferta/' + b.id}>
                Volta · {b.data.source}
              </Link>
              Desembolso {money(cash)} · Equivalente {money(equivalent)}
            </div>
          ))}
        </>
      )}
    </div>
  )
}
