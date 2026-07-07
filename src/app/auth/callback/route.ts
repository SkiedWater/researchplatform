import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import type { EmailOtpType } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

// First successful sign-in of an invited user -> mark their invite accepted.
// Server-side only; the service-role client never leaves this module graph.
async function markInviteAccepted(email: string | undefined) {
  if (!email) return
  const admin = createAdminClient()
  await admin
    .from('invites')
    .update({ status: 'accepted', accepted_at: new Date().toISOString() })
    .eq('email', email)
    .eq('status', 'pending')
}

// Handles the link the user clicks in their email. Supports both flows:
// - PKCE (?code=...) from signInWithOtp on our login page
// - token-hash (?token_hash=...&type=...) from Supabase-hosted emails (invites)
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const tokenHash = searchParams.get('token_hash')
  const type = searchParams.get('type') as EmailOtpType | null
  const next = searchParams.get('next') ?? '/'

  const supabase = await createClient()

  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      await markInviteAccepted(data.user?.email)
      return NextResponse.redirect(`${origin}${next}`)
    }
  } else if (tokenHash && type) {
    const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type })
    if (!error) {
      await markInviteAccepted(data.user?.email)
      return NextResponse.redirect(`${origin}${next}`)
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth`)
}
