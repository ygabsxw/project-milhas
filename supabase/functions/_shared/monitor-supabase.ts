import { createClient } from 'npm:@supabase/supabase-js@2.121.0'
import { storedKey } from './keys.ts'
import type { MonitorRuntime } from './monitor-db.ts'

function adminDb() {
  const url = Deno.env.get('SUPABASE_URL')
  const key = storedKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !key) throw new Error('not_configured')
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

export const supabaseMonitorRuntime: MonitorRuntime = {
  env: (name) => Deno.env.get(name),
  adminDb,
  async authenticate(token) {
    const { data, error } = await adminDb().auth.getUser(token)
    return error ? null : data.user?.id ?? null
  },
}
