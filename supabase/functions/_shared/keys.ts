export function storedKey(dictionary: string, legacy: string) {
  try {
    const key = JSON.parse(Deno.env.get(dictionary) ?? '{}').default
    if (typeof key === 'string' && key) return key
  } catch {
    /* A CLI local pode disponibilizar apenas as chaves legadas. */
  }
  return Deno.env.get(legacy)
}
