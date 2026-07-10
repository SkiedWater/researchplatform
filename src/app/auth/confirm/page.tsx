'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { EmailOtpType } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/client'
import { confirmInviteAccepted } from './actions'

// Supabase's default (non-SMTP) email templates send admin-invited users to
// a hosted verify endpoint that redirects back here with the session in a
// URL fragment (#access_token=...) — fragments never reach a server route
// handler, so this must run client-side to read window.location.hash.
// Also supports ?code= and ?token_hash=&type= for robustness.
export default function ConfirmPage() {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    async function run() {
      const supabase = createClient()
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
      const accessToken = hashParams.get('access_token')
      const refreshToken = hashParams.get('refresh_token')

      const searchParams = new URLSearchParams(window.location.search)
      const code = searchParams.get('code')
      const tokenHash = searchParams.get('token_hash')
      const type = searchParams.get('type') as EmailOtpType | null

      let email: string | undefined
      let authError: string | undefined

      if (accessToken && refreshToken) {
        const { data, error } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        })
        email = data.user?.email
        authError = error?.message
      } else if (code) {
        const { data, error } = await supabase.auth.exchangeCodeForSession(code)
        email = data.user?.email
        authError = error?.message
      } else if (tokenHash && type) {
        const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type })
        email = data.user?.email
        authError = error?.message
      } else {
        authError = 'This link is invalid or has expired.'
      }

      if (cancelled) return

      if (authError) {
        setError(authError)
        return
      }

      if (email) await confirmInviteAccepted(email)
      if (!cancelled) router.replace('/')
    }

    run()
    return () => {
      cancelled = true
    }
  }, [router])

  return (
    <main className="login-scene">
      <div className="login-card" style={{ textAlign: 'center' }}>
        <span
          className="brand-mark"
          style={{ width: 40, height: 40, borderRadius: 11, fontSize: 20, margin: '0 auto 18px' }}
        >
          R
        </span>
        <p className="muted" style={{ fontSize: 14 }}>{error ?? 'Signing you in…'}</p>
        {error && (
          <p style={{ fontSize: 14, marginTop: 14 }}>
            <a href="/login" style={{ color: 'var(--accent-text)', fontWeight: 500 }}>
              Back to login
            </a>
          </p>
        )}
      </div>
    </main>
  )
}
