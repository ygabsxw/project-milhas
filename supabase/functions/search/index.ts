import { createClient } from '@supabase/supabase-js'
import { storedKey } from '../_shared/keys.ts'
import { createFlightHandler } from './handler.ts'

const clientOptions = { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } }
const handleFlightSearch = createFlightHandler({
  env: (name) => Deno.env.get(name),
  async authenticate(token) {
    const url = Deno.env.get('SUPABASE_URL')
    const key = storedKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY')
    if (!url || !key) throw new Error('not_configured')
    const user = createClient(url, key, {
      ...clientOptions, global: { headers: { Authorization: 'Bearer ' + token } },
    })
    const { data, error } = await user.auth.getUser(token)
    if (error || !data.user) return null
    const [active, admin] = await Promise.all([
      user.rpc('is_active_member'), user.rpc('is_family_admin'),
    ])
    if (active.error || admin.error) throw new Error('membership_unavailable')
    return { userId: data.user.id, active: active.data === true, admin: admin.data === true }
  },
  adminDb() {
    const url = Deno.env.get('SUPABASE_URL')
    const key = storedKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY')
    if (!url || !key) throw new Error('not_configured')
    return createClient(url, key, clientOptions)
  },
})

Deno.serve(handleFlightSearch)
