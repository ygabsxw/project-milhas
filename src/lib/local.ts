import { matchesAlert } from '../../supabase/functions/_shared/alert-match'
import type { Adapter } from '../app/store'
import type { RecordRow, Row } from '../domain/model'
import { seed } from './demo'
const key = 'avoa.demo.v1'
type State = { rows: RecordRow[]; history: Row<'offer'>[] }
function write(state: State) {
  localStorage.setItem(key, JSON.stringify(state))
}
function read(): State {
  const data = localStorage.getItem(key)
  if (data) return JSON.parse(data)
  const state = { rows: seed(), history: [] }
  write(state)
  return state
}
function relevant(data: Row<'offer'>['data']) {
  return JSON.stringify(
    Object.entries(data)
      .filter(([k, v]) => k !== 'observedAt' && v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b)),
  )
}
export const local: Adapter = {
  async list() {
    return read().rows
  },
  async versions(id) {
    return read().history.filter((r) => r.id === id)
  },
  async save(row) {
    const state = read()
    const prev = state.rows.find((r) => r.id === row.id)
    if (prev?.kind === 'offer' && JSON.stringify(prev.data) !== JSON.stringify(row.data))
      state.history.unshift(prev)
    state.rows = [row, ...state.rows.filter((r) => r.id !== row.id)]
    if (row.kind === 'offer' && (prev?.kind !== 'offer' || relevant(prev.data) !== relevant(row.data))) {
      const profile = state.rows.find((r) => r.kind === 'profile')?.data
      const registered = state.rows.some(
        (r) => r.kind === 'tracking' && r.data.offerId === row.id && r.data.registered,
      )
      const matched = state.rows.find((r) => {
        if (r.kind !== 'alert') return false
        const trip = state.rows.find((t) => t.kind === 'trip' && t.id === r.data.tripId)
        return matchesAlert(r.data, row.data, {
          profile,
          registered,
          trip: trip?.kind === 'trip' ? trip.data : undefined,
        })
      })
      if (matched?.kind === 'alert')
        state.rows.unshift({
          ...row,
          id: crypto.randomUUID(),
          kind: 'notice',
          data: {
            offerId: row.id,
            alertId: matched.id,
            title: row.data.title,
            message: matched.data.name,
            createdAt: row.updated_at,
          },
        })
    }
    write(state)
    return row.id
  },
  async remove(id) {
    const s = read()
    s.rows = s.rows.filter((r) => r.id !== id && r.trip_id !== id)
    s.history = s.history.filter((r) => r.id !== id)
    write(s)
  },
}
