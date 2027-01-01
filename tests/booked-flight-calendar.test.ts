import { describe, expect, it } from 'vitest'
import { calendarFlights } from '../src/features/booked-flight-calendar'

describe('importação de calendário de voos', () => {
  it('recupera trechos distintos e mantém horários UTC pendentes de revisão', () => {
    const text = [
      'BEGIN:VCALENDAR',
      'BEGIN:VEVENT',
      'DTSTART;TZID=America/Sao_Paulo:20270215T093000',
      'SUMMARY:Azul AD 1234 VCP →',
      '  FLL',
      'DESCRIPTION:Reserva fictícia\nLocalizador omitido',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'DTSTART:20270315T230000Z',
      'SUMMARY:GOL G3 123 GRU - GIG',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'SUMMARY:LATAM LA 123 GRU - MIA',
      'STATUS:CANCELLED',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n')
    expect(calendarFlights(text)).toStrictEqual([
      {
        airline: 'azul',
        number: 'AD1234',
        origin: 'VCP',
        destination: 'FLL',
        date: '2027-02-15',
        departureTime: '09:30',
      },
      {
        airline: 'gol',
        number: 'G3123',
        origin: 'GRU',
        destination: 'GIG',
        date: undefined,
        departureTime: undefined,
      },
    ])
  })
})
