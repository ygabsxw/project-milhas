import { sendTelegramNotice } from '../_shared/telegram-delivery.ts'
import { matchesAlert, telegramDeliveryAt, type AlertMatchContext } from '../_shared/alert-match.ts'
import type { AlertRule, Offer } from '../_shared/model.ts'
import { activeMember, dbRows, requireDb, uuidPattern, type AdminDb } from '../_shared/monitor-db.ts'

type Job = { id: string; owner_id: string; offer_id: string; lease: string; attempts: number }
type DbAlert = { id: string; data: AlertRule }

async function getTrip(db: AdminDb, ownerId: string, tripId: string): Promise<AlertMatchContext['trip']> {
  if (!uuidPattern.test(tripId)) return
  const trip = requireDb(await db.from('records').select('data,owner_id').eq('kind', 'trip').eq('id', tripId).maybeSingle())
  if (!trip) return
  if (trip.owner_id !== ownerId) {
    if (!Array.isArray(trip.data?.members) || !trip.data.members.includes(ownerId)) return
    const memberships = dbRows(await db.from('family_members').select('user_id,family_id')
      .in('user_id', [trip.owner_id, ownerId]).eq('active', true))
    if (memberships.length !== 2 || memberships[0].family_id !== memberships[1].family_id) return
  }
  return trip.data
}

async function processJob(db: AdminDb, job: Job) {
  const done = async (status: 'done' | 'skipped') => requireDb(await db.from('monitor_match_queue')
    .update({ status, finished_at: new Date().toISOString() })
    .eq('id', job.id).eq('lease', job.lease).eq('status', 'pending'))

  try {
    if (!await activeMember(db, job.owner_id)) return await done('skipped')
    const [row, alerts, profiles, tracking, previous] = await Promise.all([
      db.from('records').select('data').eq('kind', 'offer').eq('id', job.offer_id)
        .eq('owner_id', job.owner_id).maybeSingle(),
      db.from('records').select('id,data').eq('owner_id', job.owner_id).eq('kind', 'alert')
        .order('updated_at', { ascending: false }).limit(200).returns<DbAlert[]>(),
      db.from('records').select('data').eq('owner_id', job.owner_id).eq('kind', 'profile')
        .order('updated_at', { ascending: false }).limit(1),
      db.from('records').select('data').eq('owner_id', job.owner_id).eq('kind', 'tracking')
        .filter('data->>offerId', 'eq', job.offer_id).limit(1),
      db.from('records').select('data').eq('owner_id', job.owner_id).eq('kind', 'notice')
        .filter('data->>offerId', 'eq', job.offer_id).order('data->>createdAt', { ascending: false }).limit(1),
    ])
    const offer = requireDb(row)?.data as Offer | undefined
    if (!offer) return await done('skipped')
    const profile = dbRows(profiles)[0]?.data
    const registered = dbRows(tracking)[0]?.data?.registered === true
    const lastNotice = dbRows(previous)[0]?.data
    const candidates: { ruleId: string; deliveryAt: string | null; type: 'match' | 'correction' }[] = []
    const trips = new Map<string, AlertMatchContext['trip']>()

    for (const { id, data } of dbRows(alerts)) {
      if (data.mode === 'off') continue
      if (data.tripId && !trips.has(data.tripId)) trips.set(data.tripId, await getTrip(db, job.owner_id, data.tripId))
      const trip = data.tripId ? trips.get(data.tripId) : undefined
      const matched = matchesAlert(data, offer, { profile, trip, registered })
      const correction = !matched && lastNotice?.alertId === id && lastNotice.eventType !== 'correction' &&
        (!data.tripId || trip?.status === 'planned')
      if (!matched && !correction) continue
      const deliveryAt = data.telegram ? telegramDeliveryAt(data, profile?.timezone) : null
      candidates.push({ ruleId: id, deliveryAt, type: correction ? 'correction' : 'match' })
    }

    // Prefer a matching rule with the earliest enabled Telegram delivery.
    candidates.sort((a, b) => b.type.localeCompare(a.type) || (a.deliveryAt ?? '~').localeCompare(b.deliveryAt ?? '~'))
    for (const candidate of candidates) {
      const inserted = requireDb(await db.rpc('monitor_publish_match', {
        job_id: job.id,
        lease_id: job.lease,
        rule_id: candidate.ruleId,
        title: candidate.type === 'correction' ? 'Condições atualizadas' : offer.title,
        summary: candidate.type === 'correction'
          ? 'Uma oportunidade que gerou aviso foi atualizada. Confira as novas condições.'
          : offer.kind === 'quote'
          ? 'Cotação compatível com o alerta. Confira as condições e a disponibilidade na fonte.'
          : 'Oportunidade compatível com o alerta. Confira as condições na fonte.',
        delivery_at: candidate.deliveryAt,
        event_type: candidate.type,
      }))
      if (inserted) break
    }
    await done('done')
  } catch {
    const delay = Math.min(120, 2 ** job.attempts) * 60_000
    requireDb(await db.from('monitor_match_queue').update({
      next_run_at: new Date(Date.now() + delay).toISOString(),
      ...(job.attempts >= 6 ? { status: 'failed', finished_at: new Date().toISOString() } : {}),
    }).eq('id', job.id).eq('lease', job.lease).eq('status', 'pending'))
  }
}

export async function matchDue(db: AdminDb) {
  const jobs = dbRows<Job>(await db.rpc('monitor_claim_matches'))
  await Promise.allSettled(jobs.map((job) => processJob(db, job)))
}

type Delivery = { id: string; owner_id: string; chat_id: number; lease: string; attempts: number; mode: string }

async function deliverGroup(db: AdminDb, token: string, jobs: Delivery[]) {
  const { owner_id: owner, chat_id: chat } = jobs[0]
  const link = requireDb(await db.from('monitor_telegram_links').select('linked_chat_id')
    .eq('owner_id', owner).eq('linked_chat_id', chat).maybeSingle())
  const result = link && await activeMember(db, owner)
    ? await sendTelegramNotice(token, chat, jobs.length)
    : { status: 'failure' as const, permanent: true, code: 'revoked' }

  await Promise.all(jobs.map((job) => {
    const delay = Math.max(result.retryAfter ?? 0, Math.min(3600, 60 * 2 ** job.attempts))
    const next = new Date(Date.now() + delay * 1000).toISOString()
    const fields = result.status === 'sent'
      ? { status: 'sent', sent_at: new Date().toISOString(), last_error: null }
      : { status: result.permanent || job.attempts >= 6 ? 'failed' : 'pending', last_error: result.code, next_run_at: next }
    return db.from('monitor_telegram_outbox').update(fields).eq('id', job.id).eq('lease', job.lease)
      .eq('status', 'pending').then(requireDb)
  }))
}

export async function dispatchDue(db: AdminDb, token: string | undefined) {
  if (!token) return
  const rows = dbRows<Delivery>(await db.rpc('monitor_claim_telegram'))
  const groups = new Map<number, Delivery[]>()
  for (const row of rows) {
    const group = groups.get(row.chat_id)
    if (group) group.push(row)
    else groups.set(row.chat_id, [row])
  }
  // Each chat receives at most one message per batch, irrespective of how many alerts matched.
  await Promise.allSettled([...groups.values()].map((group) => deliverGroup(db, token, group)))
}
