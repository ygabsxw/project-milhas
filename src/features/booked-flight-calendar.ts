type CalendarFlight = {
  airline?: 'azul' | 'gol' | 'latam'
  number?: string
  origin?: string
  destination?: string
  date?: string
  departureTime?: string
}

export const maxCalendarBytes = 256 * 1024

const airlineByCode: Record<string, NonNullable<CalendarFlight['airline']>> = {
  ad: 'azul',
  g3: 'gol',
  la: 'latam',
  jj: 'latam',
  azul: 'azul',
  gol: 'gol',
  latam: 'latam',
}

function flightFromEvent(event: Map<string, string>): CalendarFlight | undefined {
  if (event.get('STATUS')?.toUpperCase() === 'CANCELLED') return
  const text = [event.get('SUMMARY'), event.get('LOCATION'), event.get('DESCRIPTION')]
    .filter(Boolean)
    .join('\n')
  const flightNumber = text.match(/\b(AD|G3|LA|JJ)\s?-?\s?(\d{1,4}[A-Z]?)\b/i)
  const airlineName = flightNumber?.[1] ?? text.match(/\b(Azul|GOL|LATAM)\b/i)?.[1]
  const route =
    text.match(/\b([A-Z]{3})\s*(?:→|->|–|-|\bto\b|\bpara\b)\s*([A-Z]{3})\b/) ??
    text.match(/\(([A-Z]{3})\)[^\n]{0,70}(?:→|->|–| - |\bto\b|\bpara\b)[^\n]{0,70}\(([A-Z]{3})\)/)
  if (!route && !flightNumber) return

  // A UTC timestamp alone cannot supply the departure city's local date and time.
  const start = event
    .get('DTSTART')
    ?.match(/^(\d{4})(\d{2})(\d{2})(?:T([01]\d|2[0-3])([0-5]\d)(?:[0-5]\d)?)?$/)
  const date = start && `${start[1]}-${start[2]}-${start[3]}`
  const validDate =
    date && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date
  return {
    airline: airlineName ? airlineByCode[airlineName.toLowerCase()] : undefined,
    number: flightNumber ? flightNumber[1].toUpperCase() + flightNumber[2].toUpperCase() : undefined,
    origin: route?.[1],
    destination: route?.[2],
    date: validDate ? date : undefined,
    departureTime: validDate && start?.[4] ? `${start[4]}:${start[5]}` : undefined,
  }
}

export function calendarFlights(content: string) {
  if (content.length > maxCalendarBytes || !/^BEGIN:VCALENDAR\s*$/m.test(content)) return []
  const lines = content.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)
  const flights: CalendarFlight[] = []
  let event: Map<string, string> | undefined
  let componentDepth = 0
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      event = new Map()
      componentDepth = 0
    } else if (event && line === 'END:VEVENT') {
      const flight = flightFromEvent(event)
      if (flight) flights.push(flight)
      if (flights.length === 30) break
      event = undefined
    } else if (event && line.startsWith('BEGIN:')) {
      componentDepth++
    } else if (event && line.startsWith('END:')) {
      componentDepth = Math.max(0, componentDepth - 1)
    } else if (event && componentDepth === 0) {
      const field = line.match(/^(SUMMARY|LOCATION|DESCRIPTION|DTSTART|STATUS)(?:;[^:]*)?:(.*)$/)
      if (field && !event.has(field[1])) {
        event.set(field[1], field[2].replace(/\\[nN]/g, '\n').replace(/\\([,;\\])/g, '$1'))
      }
    }
  }
  return flights
}
