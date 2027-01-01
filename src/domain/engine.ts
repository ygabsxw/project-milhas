import { knownBonusBps } from '../../supabase/functions/_shared/alert-match'
import {
  active,
  isoDay,
  num,
  norm,
  passengers,
  same,
  type Offer,
  type Profile,
  type Search,
  type Wallet,
} from './model'

function rational(x: number, y: number, z: number, round = true) {
  if (![x, y, z].every(Number.isSafeInteger) || z <= 0) return undefined
  const n = BigInt(x) * BigInt(y)
  const value = Number((n + (round ? ((n < 0n ? -1n : 1n) * BigInt(z)) / 2n : 0n)) / BigInt(z))
  if (!Number.isSafeInteger(value)) return undefined
  return value
}
export const perThousand = (money?: number, points?: number) =>
  money != null && points && points > 0 ? rational(money, 1000, points) : undefined
export const additional = (a: number, b: number, pointsA: number, pointsB: number) =>
  perThousand(b - a, pointsB - pointsA)
export function applicable(o: Offer, p: Profile, partner = o.partner) {
  return knownBonusBps({ ...o, partner }, p)
}
export function simulate(
  o: Offer,
  p: Profile,
  points: number,
  registered = false,
  partner = o.partner,
  used = o.usedBonus,
  now = Date.now(),
) {
  const reasons: string[] = []
  if (!active(o, now) || !o.expiresAt) reasons.push('Validade a confirmar ou encerrada')
  if (o.requiresRegistration == null) reasons.push('Confirme se há cadastro obrigatório')
  if (o.requiresRegistration && !registered) reasons.push('Cadastro obrigatório antes de participar')
  if (o.cap != null && used == null) reasons.push('Confirme quanto do teto de bônus já foi usado')
  const invalid = points < (o.min || 1) || !!(points % (o.multiple || 1))
  if (invalid) reasons.push('Confira o mínimo e o múltiplo')
  const transfer = o.category === 'transfer'
  const excluded = o.excluded?.some((ex) => same(ex, partner))
  const bps = applicable(o, p, partner)
  if (excluded) reasons.push('Origem excluída do bônus')
  if (transfer && (!o.ratioIn || !o.ratioOut || !partner || (o.partner && !same(partner, o.partner))))
    reasons.push('Confirme a origem e a paridade')
  if (!excluded && bps == null) reasons.push('Faixa de bônus a confirmar')
  const base = transfer
    ? o.ratioIn && o.ratioOut
      ? rational(points, o.ratioOut, o.ratioIn, false)
      : undefined
    : points
  const raw = invalid || base == null || bps == null ? undefined : rational(base, bps, 10000, false)
  const bonus =
    raw == null
      ? undefined
      : Math.min(raw, Math.max(0, (o.cap ?? Number.MAX_SAFE_INTEGER) - (used ?? 0)))
  const total =
    base != null && bonus != null && Number.isSafeInteger(base + bonus) ? base + bonus : undefined
  if (total == null && !reasons.length) reasons.push('Confira a quantidade e a faixa')
  return { base, bonus, total, reasons, bps }
}
export function totalBrl(o: Offer) {
  if (
    o.price == null ||
    o.unit !== 'total' ||
    o.extras == null ||
    !o.currency ||
    (!o.feesIncluded && (o.feesIncluded !== false || o.fees == null))
  )
    return
  const total = o.price + o.extras + (o.feesIncluded ? 0 : o.fees!)
  if (!Number.isSafeInteger(total)) return
  return o.currency === 'BRL'
    ? total
    : o.fx?.rateMicros && o.fx.source && o.fx.at
      ? rational(total, o.fx.rateMicros, 1000000)
      : undefined
}
export const inWindow = (d?: string, target?: string, flex = 0) =>
  !target ? !d : !!d && Math.abs(Date.parse(d) - Date.parse(target)) <= flex * 86400000
export function onRoute(o: Offer, s: Search) {
  return (
    o.kind === 'quote' &&
    o.category === 'flight' &&
    active(o) &&
    s.origins.includes(o.origin ?? '') &&
    (!s.destinations.length || s.destinations.includes(o.destination ?? '')) &&
    inWindow(o.depart, s.depart, s.flex) &&
    inWindow(o.back, s.back, s.flex) &&
    (!o.cabin || o.cabin === s.cabin)
  )
}
export type Strategy = {
  label: string
  cash?: number
  equivalent?: number
  reasons: string[]
  remaining?: number
  after?: string
  details?: string
  blocked?: boolean
}
export function inventory(wallets: Wallet[], program: string | undefined) {
  return wallets
    .filter((w) => same(w.program, program) && (!w.expires || w.expires >= isoDay()))
    .sort((a, b) => (a.expires ?? '9999').localeCompare(b.expires ?? '9999'))
}
function spend(wallets: Wallet[], need: number) {
  let left = need,
    value: number | undefined = 0,
    balance = 0
  for (const lot of wallets) {
    balance += lot.points
    const used = Math.min(left, lot.points)
    if (used) {
      const portion = lot.valuation == null ? undefined : rational(used, lot.valuation, 1000)
      value =
        portion == null || value == null || !Number.isSafeInteger(value + portion)
          ? undefined
          : value + portion
    }
    left -= used
  }
  return { missing: left, value, remaining: Math.max(0, balance - need) }
}
export function strategies(
  o: Offer,
  s: Search,
  wallets: Wallet[],
  campaigns: { offer: Offer; registered?: boolean }[],
  profile: Profile,
): Strategy[] {
  const cash = totalBrl(o),
    reasons: string[] = []
  if (!o.complete || o.kind !== 'quote' || !onRoute(o, s)) reasons.push('Itinerário a confirmar')
  if (
    o.adults !== s.adults ||
    o.children !== s.children ||
    o.infants !== s.infants ||
    (o.seats ?? 0) < passengers(s)
  )
    reasons.push('Sem confirmação para o grupo')
  if (o.stops == null) reasons.push('Escalas a confirmar')
  if (!o.cabin || o.bags == null) reasons.push('Cabine ou bagagem a confirmar')
  if (
    !o.expiresAt ||
    o.freshness === 'announced' ||
    o.freshness === 'cached' ||
    o.freshness === 'stale' ||
    o.depart! < isoDay()
  )
    reasons.push('Revalidar disponibilidade')
  if (cash == null) reasons.push('Confirme total, taxas, adicionais e câmbio')
  if (!o.points) return [{ label: 'Dinheiro', cash, equivalent: cash, reasons }]
  const used = spend(inventory(wallets, o.program), o.points)
  if (used.value == null) reasons.push('Defina o valor do milheiro na carteira')
  const available = used.missing === 0
  if (cash != null && used.value != null && !Number.isSafeInteger(cash + used.value))
    reasons.push('Valores fora do limite de cálculo')
  const list: Strategy[] = [
    {
      label: o.price ? 'Pontos + dinheiro' : 'Saldo atual',
      cash,
      equivalent:
        available && cash != null && used.value != null && Number.isSafeInteger(cash + used.value)
          ? cash + used.value
          : undefined,
      reasons: available ? reasons : [...reasons, 'Faltam ' + num(used.missing) + ' pontos'],
      remaining: used.remaining,
    },
  ]
  if (available || !o.program || o.unit !== 'total') return list
  for (const { offer: c, registered } of campaigns) {
    if (
      c.freshness === 'stale' ||
      !same(c.program, o.program) ||
      !active(c) ||
      !['purchase', 'transfer'].includes(c.category)
    )
      continue
    const buy = c.category === 'purchase'
    if (!buy && (!c.partner || same(c.partner, c.program))) continue
    const src = inventory(wallets, c.partner)
    const limit = buy ? c.points : src.reduce((n, w) => n + w.points, 0)
    if (!limit || !Number.isSafeInteger(limit)) continue
    const step = c.multiple || 1
    let low = Math.ceil((c.min || 1) / step),
      high = Math.floor(limit / step)
    while (!buy && low < high) {
      const mid = low + Math.floor((high - low) / 2)
      if ((simulate(c, profile, mid * step, registered).total ?? 0) >= used.missing) high = mid
      else low = mid + 1
    }
    const amount = buy ? limit : low * step
    if (amount > limit) continue
    const calculation = simulate(c, profile, amount, registered)
    if (calculation.total == null || calculation.total < used.missing) continue
    const cost = totalBrl(c)
    const originValue = buy ? 0 : spend(src, amount).value
    const rc = [...reasons, ...calculation.reasons]
    if (cost == null || originValue == null) rc.push('Custo de aquisição a confirmar')
    const after = c.creditAt
    const blocked =
      !!after &&
      ((!!o.expiresAt && Date.parse(after) >= Date.parse(o.expiresAt)) ||
        (!!o.depart && after.slice(0, 10) > o.depart))
    if (blocked) rc.push('Crédito pode chegar após a expiração')
    else rc.push(after ? 'Aguarde o crédito e reconfirme os assentos' : 'Confirme o prazo de crédito')
    const out =
      cash != null && cost != null && Number.isSafeInteger(cash + cost) ? cash + cost : undefined
    list.push({
      label:
        (buy ? 'Comprar ' : 'Transferir ') + num(amount) + ' pts · ' + (buy ? c.program : c.partner),
      cash: out,
      equivalent:
        out != null &&
        used.value != null &&
        originValue != null &&
        Number.isSafeInteger(out + used.value + originValue)
          ? out + used.value + originValue
          : undefined,
      remaining: calculation.total - used.missing,
      reasons: rc,
      after,
      blocked,
      details: c.title,
    })
  }
  return list
}
export function medianDaily(observations: Offer[], reference: Offer, min = 10) {
  const days = new Map<string, number>()
  const keys = [
    'origin',
    'destination',
    'depart',
    'back',
    'cabin',
    'bags',
    'adults',
    'children',
    'infants',
    'stops',
  ] as const
  for (const o of observations) {
    const amount = totalBrl(o)
    if (
      amount == null ||
      o.points ||
      !o.complete ||
      o.kind !== 'quote' ||
      keys.some((k) => o[k] !== reference[k] || (k !== 'back' && o[k] == null))
    )
      continue
    const day = o.observedAt.slice(0, 10)
    days.set(day, Math.min(days.get(day) ?? Infinity, amount))
  }
  const prices = [...days.values()].sort((a, b) => a - b),
    n = prices.length
  return {
    days: n,
    median:
      n >= min
        ? Math.round((prices[Math.floor((n - 1) / 2)] + prices[Math.floor(n / 2)]) / 2)
        : undefined,
  }
}

// Os dois bilhetes são observações independentes. Um mesmo saldo só pode ser gasto uma vez.
export function separateLegs(
  out: Offer,
  back: Offer,
  s: Search,
  wallets: Wallet[],
  profile: Profile,
  approved: boolean,
) {
  if (
    !approved ||
    !s.back ||
    !s.destinations.length ||
    !out.depart ||
    !back.depart ||
    out.depart >= back.depart ||
    out.origin !== back.destination ||
    out.destination !== back.origin ||
    out.bags !== back.bags
  )
    return
  const a = strategies(out, { ...s, back: undefined }, wallets, [], profile)[0]
  const b = strategies(
    back,
    { ...s, origins: s.destinations, destinations: s.origins, depart: s.back, back: undefined },
    wallets,
    [],
    profile,
  )[0]
  if (a.reasons.length || b.reasons.length || a.cash == null || b.cash == null) return
  const cash = a.cash + b.cash
  let equivalent = cash
  const need = new Map<string, number>()
  for (const leg of [out, back])
    if (leg.points && leg.program) {
      const key = norm(leg.program)
      need.set(key, (need.get(key) ?? 0) + leg.points)
    }
  for (const [program, points] of need) {
    const usage = spend(inventory(wallets, program), points)
    if (usage.missing || usage.value == null) return
    equivalent += usage.value
  }
  if (Number.isSafeInteger(equivalent)) return { cash, equivalent }
}
