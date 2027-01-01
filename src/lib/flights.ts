import { FunctionsHttpError } from '@supabase/supabase-js'
import { cloud, invokeCloud } from './cloud'
import {
  emptyFlightResult,
  flightMode,
  type FlightHealth,
  type FlightSearchRequest,
  type FlightSearchResult,
} from '../../supabase/functions/search/contracts'

export type {
  CalendarPrice,
  ExploreDestination,
  FlightHealth,
  FlightLeg,
  FlightMode,
  FlightOption,
  FlightSearchRequest,
  FlightSearchResult,
} from '../../supabase/functions/search/contracts'
export { flightCapabilities, flightRegions } from '../../supabase/functions/search/contracts'

export const cashSearchUrl = 'https://www.google.com/travel/flights?hl=pt-BR'

export const pointsCampaignSources = [
  { name: 'Livelo', url: 'https://www.livelo.com.br/ofertas' },
  { name: 'Esfera', url: 'https://www.esfera.com.vc/transfira-pontos-esfera' },
] as const

export const awardSearchSources = [
  {
    name: 'Smiles',
    url: 'https://www.smiles.com.br/',
    description: 'Confira resgates e assentos no programa.',
  },
  {
    name: 'LATAM Pass',
    url: 'https://latampass.latam.com/br/pt',
    description: 'Confira resgates na LATAM e em parceiras.',
  },
  {
    name: 'Azul Fidelidade',
    url: 'https://passagens.voeazul.com.br/pt/buscador-de-pontos',
    description: 'Consulte a tarifa em pontos e as taxas.',
  },
  {
    name: 'TAP Miles&Go',
    url: 'https://www.flytap.com/pt-br/miles-and-go',
    description: 'Consulte a disponibilidade no programa.',
  },
  {
    name: 'Iberia Club',
    url: 'https://www.iberia.com/br/iberiaclub/',
    description: 'Pesquise resgates com Avios.',
  },
  {
    name: 'AAdvantage',
    url: 'https://www.aa.com.br/',
    description: 'Pesquise resgates no site da American Airlines.',
  },
  {
    name: 'Seats.aero',
    url: 'https://seats.aero/',
    description: 'Descubra opções em cache e alertas pontuais. Confirme o resgate no programa.',
  },
] as const

const cabinNames = {
  economy: 'Econômica',
  premium: 'Econômica premium',
  business: 'Executiva',
  first: 'Primeira classe',
}

export function externalSearchText(request: FlightSearchRequest) {
  const displayDay = (value: string) => value.split('-').reverse().join('/')
  const seats = `${request.adults} adulto(s), ${request.children} criança(s), ${request.infants} bebê(s) de colo`
  const additionalSeats = request.infantsInSeat ? ` e ${request.infantsInSeat} bebê(s) em assento` : ''
  const tripDates = [
    request.depart && `Ida em ${displayDay(request.depart)}`,
    request.back && `Volta em ${displayDay(request.back)}`,
    request.flex > 0 && `Datas flexíveis em até ${request.flex} dias`,
  ]
    .filter(Boolean)
    .join(' · ')
  return [
    `${request.origins.join(', ') || 'Origem a definir'} → ${request.destinations.join(', ') || 'Qualquer destino'}`,
    tripDates || 'Datas a definir',
    seats + additionalSeats,
    cabinNames[request.cabin],
  ].join('\n')
}

export async function searchFlights(request: FlightSearchRequest): Promise<FlightSearchResult> {
  const mode = flightMode(request)
  if (!cloud)
    return emptyFlightResult(
      mode,
      'not_configured',
      'Busca externa e cotações manuais estão disponíveis.',
    )
  try {
    const { data, error } = await invokeCloud<FlightSearchResult>('search', request)
    if (error instanceof FunctionsHttpError) {
      const response = await (error.context as Response).json().catch(() => undefined)
      if (response && 'status' in response && Array.isArray(response.flights))
        return { ...response, mode }
    }
    if (!error && data) return data
  } catch {
    /* Qualquer falha de rede preserva a opção de pesquisa externa. */
  }
  return emptyFlightResult(
    mode,
    'temporary_error',
    'Não foi possível consultar voos agora. Você pode abrir a pesquisa externa.',
  )
}

export async function searchFlightStatus(): Promise<FlightHealth> {
  if (!cloud) return { configured: false, admin: false }
  try {
    const { data, error } = await invokeCloud<FlightHealth>('search', { intent: 'health' })
    if (!error && data) return data
  } catch {
    /* A busca continua disponível por fontes externas. */
  }
  return { configured: false, admin: false }
}
