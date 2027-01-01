import type { Offer, Search, AlertRule } from '../../supabase/functions/_shared/model'
export type * from '../../supabase/functions/_shared/model'
export type Profile = {
  name: string
  airports: string[]
  clubs: string[]
  levels: string[]
  banks: string[]
  programs: string[]
  timezone: string
  preferences?: string
}
export type Wallet = {
  program: string
  points: number
  expires?: string
  valuation?: number
  cost?: number
}
export type Trip = {
  name: string
  members: string[]
  status: 'planned' | 'booked' | 'done' | 'cancelled'
  origin: string
  destination: string
  from: string
  to: string
  passengers: number
  cabin: Search['cabin']
  bags: number
  budget?: number
  notes?: string
  flight?: {
    airline: string
    number?: string
    departureTime?: string
  }
}
export type Tracking = {
  offerId: string
  saved?: boolean
  registered?: boolean
  transferred?: boolean
  credited?: boolean
  expected?: number
}
export type Notice = {
  offerId: string
  alertId: string
  title: string
  message: string
  createdAt: string
  readAt?: string
}
export type PickData = {
  title: string
  offerId?: string
  details?: string
  price?: number
  points?: number
  program?: string
}
export type Data = {
  offer: Offer
  alert: AlertRule
  profile: Profile
  wallet: Wallet
  trip: Trip
  tracking: Tracking
  search: Search
  notice: Notice
  pick: PickData
  note: { text: string }
}
export type Row<K extends keyof Data> = {
  id: string
  owner_id: string
  kind: K
  updated_at: string
  trip_id: string | null
  data: Data[K]
}
export type RecordRow = { [K in keyof Data]: Row<K> }[keyof Data]
export const kinds = {
  announcement: 'Anúncio',
  quote: 'Cotação',
  coupon: 'Cupom',
  editorial: 'Editorial',
  alert: 'Alerta de preço',
}
export const categories = {
  flight: 'Passagens',
  transfer: 'Transferência',
  purchase: 'Compra de pontos',
  club: 'Clube',
  shopping: 'Compras bonificadas',
  redemption: 'Resgate',
  balance: 'Renovação e reativação',
  partner: 'Parceiros',
}
export const cabins = {
  economy: 'Econômica',
  premium: 'Econômica premium',
  business: 'Executiva',
  first: 'Primeira classe',
}
export const emptyProfile: Profile = {
  name: '',
  airports: [],
  programs: [],
  banks: [],
  levels: [],
  clubs: [],
  timezone: 'America/Sao_Paulo',
}
export const isoDay = (add = 0) => {
  const d = new Date()
  d.setDate(d.getDate() + add)
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}
export const passengers = (s: Pick<Search, 'adults' | 'children' | 'infants'>) =>
  s.adults + s.children + s.infants
export const active = (o: Offer, now = Date.now()) =>
  !o.review &&
  (!o.startsAt || Date.parse(o.startsAt) <= now) &&
  (!o.expiresAt || Date.parse(o.expiresAt) > now)
export const norm = (s?: string) =>
  s
    ?.normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim() ?? ''
export const same = (a?: string, b?: string) => !!a && !!b && norm(a) === norm(b)
export const num = (n: number) => n.toLocaleString('pt-BR')
export const money = (n?: number, currency = 'BRL') =>
  n == null
    ? 'A confirmar'
    : (n / 100).toLocaleString('pt-BR', {
        style: 'currency',
        currency: /^[A-Z]{3}$/.test(currency) ? currency : 'BRL',
        minimumFractionDigits: n % 100 === 0 ? 0 : 2,
      })
export const shortDate = (s?: string) =>
  s
    ? new Date(s.length === 10 ? s + 'T12:00' : s)
        .toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
        .replace(' de ', ' ')
        .replace('.', '')
    : 'Sem data'
export const timestamp = (s?: string) =>
  s ? new Date(s).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'Não informado'
export const dateRange = (o: { depart?: string; back?: string }) =>
  shortDate(o.depart) + (o.back ? ' – ' + shortDate(o.back) : '')
export const cents = (s: string) => {
  if (!/^\d{1,10}([.,]\d{1,2})?$/.test(s)) return undefined
  const [a, b = ''] = s.split(/[.,]/)
  return Number(a) * 100 + Number(b.padEnd(2, '0'))
}
export const safeLink = (s?: string) => {
  try {
    const u = new URL(s ?? '')
    if (u.protocol === 'https:' && !u.username && !u.password) return u.href
  } catch {
    return undefined
  }
}
export const split = (s: string) =>
  s
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean)
export const defaultSearch = (airports: string[] = [], demo = false): Search => ({
  origins: airports.length ? airports : ['GRU'],
  destinations: demo ? ['GIG'] : [],
  depart: isoDay(45),
  back: isoDay(52),
  adults: demo ? 2 : 1,
  children: 0,
  infants: 0,
  cabin: 'economy',
  flex: 0,
})
