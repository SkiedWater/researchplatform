import 'server-only'
import { createClient } from '@supabase/supabase-js'

// Service-role client. Bypasses RLS — use ONLY for invites and admin actions
// in server actions / route handlers, after verifying the caller is an admin.
// The 'server-only' import makes any client-side import a build error.
export function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}
