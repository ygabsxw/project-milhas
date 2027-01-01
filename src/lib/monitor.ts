import { FunctionsHttpError } from '@supabase/supabase-js'
import { cloud } from './cloud'

export { matchesAlert } from '../../supabase/functions/_shared/alert-match'
export type { AlertMatchContext } from '../../supabase/functions/_shared/alert-match'

export type MonitorJobKind = 'matching' | 'telegram'
export type MonitoringStatus = {
  telegram: { configured: boolean; linked: boolean; pendingChat?: string }
  sources: {
    source_key: string
    paused: boolean
    name: string
    last_run_at: string
    last_success_at: string | null
    last_error: string | null
    next_run_at: string
  }[]
  reviewCount: number
  queue: { pending: number; failed: number; sent: number }
  failedJobs: { id: string; kind: MonitorJobKind; updatedAt: string }[]
}

async function action<T>(body: Record<string, unknown>): Promise<T> {
  if (!cloud) throw new Error('Monitoramento remoto indisponível neste modo.')
  const { data, error } = await cloud.functions.invoke<T>('monitor', { body })
  if (error instanceof FunctionsHttpError) {
    const reply = await error.context.json().catch(() => ({}))
    if (reply.status === 'waiting_for_telegram')
      throw new Error('Abra o link, inicie o bot no Telegram e volte para confirmar.')
    if (reply.status === 'not_configured')
      throw new Error('O bot do Telegram ainda precisa ser configurado.')
  }
  if (error || data == null) throw new Error('Não foi possível concluir a operação de monitoramento.')
  return data
}

export function getMonitoringStatus(): Promise<MonitoringStatus> {
  return action({ action: 'status' })
}

export async function createTelegramLink(): Promise<string> {
  const { url } = await action<{ url: string }>({ action: 'telegram_link' })
  return url
}

export async function confirmTelegramLink(): Promise<void> {
  await action({ action: 'telegram_confirm' })
}

export async function disconnectTelegram(): Promise<void> {
  await action({ action: 'telegram_disconnect' })
}

export async function retryMonitorEvent(id: string, kind: MonitorJobKind): Promise<void> {
  await action({ action: 'retry', id, kind })
}

export async function dismissMonitorEvent(id: string, kind: MonitorJobKind): Promise<void> {
  await action({ action: 'dismiss', id, kind })
}

export async function pauseFeed(key: string, paused: boolean) {
  await action({ action: 'pause_feed', key, paused })
}
