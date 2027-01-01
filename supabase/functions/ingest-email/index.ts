import { supabaseMonitorRuntime } from '../_shared/monitor-supabase.ts'
import { createHandler } from './handler.ts'

Deno.serve(createHandler(supabaseMonitorRuntime))
