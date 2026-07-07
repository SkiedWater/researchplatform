'use server'

import { createAdminClient } from '@/lib/supabase/admin'

// The client establishes its own session (see page.tsx) and then calls this
// to record acceptance — the service-role key never reaches the browser.
export async function confirmInviteAccepted(email: string) {
  const admin = createAdminClient()
  await admin
    .from('invites')
    .update({ status: 'accepted', accepted_at: new Date().toISOString() })
    .eq('email', email)
    .eq('status', 'pending')
}
