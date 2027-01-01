type DeliveryResult = { status: 'sent' | 'failure'; retryAfter?: number; code?: string; permanent?: boolean }

export async function sendTelegramNotice(
  token: string,
  chatId: number,
  count: number,
  fetcher: typeof fetch = fetch,
): Promise<DeliveryResult> {
  if (!/^\d+:[A-Za-z0-9_-]{20,}$/.test(token) || !Number.isSafeInteger(chatId) || chatId <= 0) {
    return { status: 'failure', code: 'invalid_configuration', permanent: true }
  }
  try {
    const response = await fetcher('https://api.telegram.org/bot' + token + '/sendMessage', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(6_000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: count > 1 ? 'Há novos avisos na sua central do Project Milhas.' : 'Há um novo aviso na sua central do Project Milhas.',
        link_preview_options: { is_disabled: true },
      }),
    })
    const payload = await response.json().catch(() => null)
    if (response.ok && payload?.ok === true) return { status: 'sent' }
    if (response.status === 429 || payload?.error_code === 429) {
      const seconds = Number(payload?.parameters?.retry_after)
      return { status: 'failure', code: 'rate_limit', retryAfter: Number.isFinite(seconds) ? Math.min(86_400, Math.max(30, seconds)) : 60 }
    }
    if (response.status === 403 || response.status === 400) return { status: 'failure', code: 'chat_unavailable', permanent: true }
    return { status: 'failure', code: 'temporary_error' }
  } catch {
    return { status: 'failure', code: 'temporary_error' }
  }
}
