'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

// Admin-only. Sends a Supabase Auth invite email and records an invites row.
// Authorization is checked server-side here — never trust the client.
export async function sendInvite(formData: FormData) {
  const email = String(formData.get('email') ?? '').trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    redirect('/admin/invites?error=' + encodeURIComponent('Enter a valid email address.'))
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, disabled')
    .eq('id', user.id)
    .single()
  if (!profile || profile.role !== 'admin' || profile.disabled) redirect('/')

  const hdrs = await headers()
  const origin = hdrs.get('origin') ?? `http://${hdrs.get('host')}`

  const admin = createAdminClient()
  const { error } = await admin.auth.admin.inviteUserByEmail(email, {
    // /auth/confirm (client-side) — admin invites redirect with the session
    // in a URL fragment, which a server route handler can never see.
    redirectTo: `${origin}/auth/confirm`,
  })
  if (error) {
    // error.message can be an unhelpful "{}" when the SMTP relay returns a
    // body with no error description — log the full object server-side so
    // the real cause (bad SMTP config, provider rejection, etc.) is visible.
    console.error('inviteUserByEmail failed:', {
      status: error.status,
      code: error.code,
      name: error.name,
      message: error.message,
    })
    const shown =
      error.message && error.message !== '{}'
        ? error.message
        : 'The invite email could not be sent (mail server error). Check the SMTP configuration in Supabase.'
    redirect('/admin/invites?error=' + encodeURIComponent(shown))
  }

  await admin.from('invites').insert({ email, invited_by: user.id })
  redirect('/admin/invites?sent=' + encodeURIComponent(email))
}
