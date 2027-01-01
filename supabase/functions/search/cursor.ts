import type { FlightLeg } from './contracts.ts'

const encoder = new TextEncoder()
const decoder = new TextDecoder()
const validity = 20 * 60 * 1000

function encode(bytes: Uint8Array) {
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
}

function decode(value: string) {
  return Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), (letter) =>
    letter.charCodeAt(0),
  )
}

export async function queryDigest(params: URLSearchParams | string) {
  const hash = await crypto.subtle.digest('SHA-256', encoder.encode(`milhas-flights-v1/${params}`))
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function returnCursors(
  secret: string,
  userId: string,
  queryHash: string,
  now = Date.now(),
) {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  )
  return {
    async create(token: string, leg: FlightLeg) {
      const body = encode(
        encoder.encode(JSON.stringify({ userId, queryHash, exp: now + validity, token, leg })),
      )
      const mac = await crypto.subtle.sign('HMAC', key, encoder.encode(body))
      return `${body}.${encode(new Uint8Array(mac))}`
    },
    async read(cursor: string): Promise<{ token: string; leg: FlightLeg } | undefined> {
      try {
        const [body, mac] = cursor.split('.')
        if (!(await crypto.subtle.verify('HMAC', key, decode(mac), encoder.encode(body))))
          return undefined
        const entry = JSON.parse(decoder.decode(decode(body)))
        if (entry.userId !== userId || entry.queryHash !== queryHash || entry.exp <= now)
          return undefined
        return { token: entry.token, leg: entry.leg }
      } catch {
        return undefined
      }
    },
  }
}
