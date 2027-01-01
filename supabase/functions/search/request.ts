import { z } from 'zod'
import { flightMode, flightRegions, type FlightSearchRequest } from './contracts.ts'

const days = 86_400_000
const airport = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/)
const airports = z
  .array(airport)
  .max(5)
  .transform((values) => [...new Set(values)].sort())
const maxNumber = (max: number) => z.number().int().min(0).max(max)
const hours = z.tuple([maxNumber(23), maxNumber(23)]).refine(([from, to]) => from <= to)

export function isLocalDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(value)
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

const date = z.string().refine(isLocalDate)
const requestSchema = z.strictObject({
  origins: airports,
  destinations: airports,
  depart: z.union([date, z.literal('')]),
  back: z
    .union([date, z.literal('')])
    .optional()
    .transform((value) => value || undefined),
  cabin: z.enum(['economy', 'premium', 'business', 'first']),
  adults: maxNumber(9).min(1),
  children: maxNumber(8),
  infants: maxNumber(8),
  infantsInSeat: maxNumber(8).default(0),
  flex: maxNumber(31),
  mode: z.enum(['flights', 'calendar', 'explore']).optional(),
  currency: z.enum(['BRL', 'USD', 'EUR', 'GBP']).default('BRL'),
  returnToken: z
    .string()
    .max(16_384)
    .regex(/^[\w-]+\.[\w-]+$/)
    .optional(),
  maxStops: z.union([z.literal(0), z.literal(1), z.literal(2)]).optional(),
  bags: maxNumber(9).optional(),
  maxPriceMinor: maxNumber(100_000_000).min(100).optional(),
  maxDuration: maxNumber(4320).min(15).optional(),
  airlines: z
    .array(
      z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^(?=.*[A-Z])[A-Z0-9]{2}$/),
    )
    .max(8)
    .transform((values) => [...new Set(values)].sort())
    .optional(),
  departureHours: hours.optional(),
  returnHours: hours.optional(),
  calendarEnd: date.optional(),
  tripDays: maxNumber(180).min(1).optional(),
  month: maxNumber(12).min(1).optional(),
  duration: z.enum(['weekend', 'week', 'two_weeks']).optional(),
  region: z.enum(Object.keys(flightRegions) as (keyof typeof flightRegions)[]).optional(),
})

export const todayInBrazil = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())

function dateOffset(date: string, offset: number) {
  return new Date(new Date(date).getTime() + offset * days).toISOString().slice(0, 10)
}

export function calendarWindow(request: FlightSearchRequest, today: string) {
  const start = request.calendarEnd
    ? request.depart
    : [today, dateOffset(request.depart, -request.flex)].sort()[1]
  const end = request.calendarEnd ?? dateOffset(request.depart, request.flex)
  const length =
    request.tripDays ??
    (request.back
      ? Math.max(1, (Date.parse(request.back) - Date.parse(request.depart)) / days)
      : undefined)
  return { start, end, length }
}

export function parseSearchRequest(input: unknown, today = todayInBrazil()) {
  const parsed = requestSchema.safeParse(input)
  if (!parsed.success) return { error: 'Confira aeroportos, datas e filtros escolhidos.' } as const
  const req = parsed.data
  const mode = flightMode(req)
  if (!req.origins.length || req.origins.some((v) => req.destinations.includes(v))) {
    return { error: 'Escolha aeroportos de origem e destino diferentes.' } as const
  }
  if (
    (mode !== 'explore' && (!req.destinations.length || !req.depart)) ||
    (mode === 'explore' && req.destinations.length)
  ) {
    return {
      error: 'Confira se a busca tem origem, destino e data compatíveis com o tipo de consulta.',
    } as const
  }
  if (
    (req.depart && (req.depart < today || req.depart > dateOffset(today, 365))) ||
    (req.back && (!req.depart || req.back < req.depart || req.back > dateOffset(today, 365)))
  ) {
    return { error: 'Escolha datas futuras em ordem, dentro dos próximos 365 dias.' } as const
  }
  const seats = req.adults + req.children + req.infantsInSeat
  if (seats > 9 || req.infants > req.adults || (req.bags !== undefined && req.bags > seats)) {
    return {
      error:
        'A consulta admite até nove assentos, um bebê de colo por adulto e uma bagagem de mão por assento.',
    } as const
  }
  if (req.returnToken && (mode !== 'flights' || !req.back)) {
    return { error: 'Selecione a ida de uma busca de ida e volta.' } as const
  }
  if (mode === 'calendar') {
    const { start, end, length } = calendarWindow(req, today)
    if (
      end < start ||
      (Date.parse(end) - Date.parse(start)) / days >= 200 ||
      end > dateOffset(today, 365) ||
      (length && (length > 180 || dateOffset(end, length) > dateOffset(today, 365)))
    ) {
      return {
        error: 'Escolha um intervalo de até 200 dias dentro dos próximos 365 dias, incluindo a volta.',
      } as const
    }
  }
  if (mode === 'explore' && !req.depart && req.month) {
    const currentMonth = Number(today.slice(5, 7))
    if ((req.month - currentMonth + 12) % 12 > 5) {
      return { error: 'Escolha um mês dentro dos próximos seis meses para explorar.' } as const
    }
  }
  return { request: { ...req, mode } } as const
}
