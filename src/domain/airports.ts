// Catálogo curto elaborado manualmente. Aceita também qualquer código IATA informado.
export const cities: Record<string, string> = {
  GRU: 'São Paulo',
  CGH: 'São Paulo',
  VCP: 'Campinas',
  GIG: 'Rio de Janeiro',
  SDU: 'Rio de Janeiro',
  CNF: 'Belo Horizonte',
  BSB: 'Brasília',
  REC: 'Recife',
  SSA: 'Salvador',
  FOR: 'Fortaleza',
  NAT: 'Natal',
  MCZ: 'Maceió',
  JPA: 'João Pessoa',
  FLN: 'Florianópolis',
  CWB: 'Curitiba',
  POA: 'Porto Alegre',
  BPS: 'Porto Seguro',
  MAO: 'Manaus',
  BEL: 'Belém',
  VIX: 'Vitória',
  GYN: 'Goiânia',
  CGB: 'Cuiabá',
  IGU: 'Foz do Iguaçu',
  LIS: 'Lisboa',
  OPO: 'Porto',
  EZE: 'Buenos Aires',
  AEP: 'Buenos Aires',
  SCL: 'Santiago',
  MIA: 'Miami',
  JFK: 'Nova York',
  MCO: 'Orlando',
  CDG: 'Paris',
  MAD: 'Madri',
  LHR: 'Londres',
  FCO: 'Roma',
  BCN: 'Barcelona',
  BOG: 'Bogotá',
  LIM: 'Lima',
  CUN: 'Cancún',
  FLL: 'Fort Lauderdale',
  EWR: 'Newark',
  LGA: 'Nova York',
  ORY: 'Paris',
  LGW: 'Londres',
  HND: 'Tóquio',
  NRT: 'Tóquio',
  DXB: 'Dubai',
  MVD: 'Montevidéu',
}
export const city = (code?: string) => (code ? (cities[code] ?? code) : 'Qualquer lugar')

const airportNames: Record<string, string> = {
  GRU: 'Guarulhos',
  CGH: 'Congonhas',
  VCP: 'Viracopos',
  GIG: 'Galeão',
  SDU: 'Santos Dumont',
  MIA: 'Internacional de Miami',
  FLL: 'Fort Lauderdale–Hollywood',
  JFK: 'John F. Kennedy',
  LGA: 'LaGuardia',
  EWR: 'Newark Liberty',
  CDG: 'Charles de Gaulle',
  ORY: 'Orly',
  LHR: 'Heathrow',
  LGW: 'Gatwick',
  NRT: 'Narita',
  HND: 'Haneda',
}

export const airportName = (code: string) => airportNames[code] ?? city(code)

export const airportRegions = [
  { name: 'São Paulo e região', codes: ['GRU', 'CGH', 'VCP'], aliases: 'SP SAO Campinas' },
  { name: 'Miami e região', codes: ['MIA', 'FLL'], aliases: 'sul da Flórida Fort Lauderdale' },
  { name: 'Rio de Janeiro', codes: ['GIG', 'SDU'], aliases: 'RJ RIO' },
  { name: 'Buenos Aires', codes: ['EZE', 'AEP'], aliases: 'BUE' },
  { name: 'Nova York e região', codes: ['JFK', 'LGA', 'EWR'], aliases: 'NYC New York Newark' },
  { name: 'Paris', codes: ['CDG', 'ORY'], aliases: 'PAR' },
  { name: 'Londres', codes: ['LHR', 'LGW'], aliases: 'LON London' },
  { name: 'Tóquio', codes: ['HND', 'NRT'], aliases: 'TYO Tokyo' },
]

export function airportRegion(codes: string[]) {
  return airportRegions.find(
    (region) =>
      region.codes.length === codes.length && region.codes.every((code) => codes.includes(code)),
  )
}

export const photo = (code?: string) =>
  ({ GIG: 'rio', SDU: 'rio', LIS: 'lisboa', AEP: 'buenos', EZE: 'buenos' })[code ?? '']
export const airportsValid = (codes: string[]) => codes.every((c) => /^[A-Z]{3}$/.test(c))
