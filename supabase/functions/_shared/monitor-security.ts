const encoder = new TextEncoder()

export async function sha256(text: string): Promise<string> {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(text))), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')
}

export async function matchesSecret(received: string | null, stored: string | undefined): Promise<boolean> {
  if (!received || !stored || received.length > 512) return false
  const [a, b] = await Promise.all([sha256(received), sha256(stored)])
  let difference = 0
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return difference === 0
}

export async function readBody(request: Pick<Request, 'headers' | 'body'>, maxBytes: number): Promise<string> {
  if (Number(request.headers.get('content-length')) > maxBytes || !request.body) throw new Error('invalid_body')
  const reader = request.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let size = 0
  let result = ''
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > maxBytes) {
        await reader.cancel()
        throw new Error('invalid_body')
      }
      result += decoder.decode(value, { stream: true })
    }
    return result + decoder.decode()
  } finally {
    reader.releaseLock()
  }
}

export async function verifyMailSignature(
  secret: string, channel: string, timestamp: string, signature: string, body: string, nowMs = Date.now(),
): Promise<boolean> {
  if (!/^\d{13}$/.test(timestamp) || Math.abs(nowMs - Number(timestamp)) > 300_000 ||
      !/^[a-f0-9]{64}$/.test(signature) || secret.length < 32) return false
  const bytes = Uint8Array.from(signature.match(/../g)!, (hex) => parseInt(hex, 16))
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'])
  return crypto.subtle.verify('HMAC', key, bytes, encoder.encode(channel + '.' + timestamp + '.' + body))
}
