'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  // /auth/callback redirects here with ?error=auth when a link can't be used;
  // the proxy redirects with ?disabled=1 when a disabled account is blocked.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('error') === 'auth') {
      setError(
        'That sign-in link could not be used. Links are single-use and must be ' +
          'opened in the same browser you requested them from. Request a new one below.'
      )
    } else if (params.get('disabled') === '1') {
      setError('This account has been disabled. Contact your administrator.')
    }
  }, [])

  async function sendLink(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)

    const supabase = createClient()
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        // Invite-only: never create an account from the login form.
        shouldCreateUser: false,
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    })

    setBusy(false)
    if (error) {
      // Don't reveal whether the email exists — same message either way.
      setError('Could not send a link to that address. This platform is invite-only.')
    } else {
      setSent(true)
    }
  }

  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <div className="card" style={{ width: 380, padding: '40px 36px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
          <span className="brand-mark" style={{ width: 34, height: 34, borderRadius: 9, fontSize: 17 }}>R</span>
          <h1 className="page-title" style={{ fontSize: 19 }}>Research Platform</h1>
        </div>
        <p className="muted" style={{ marginBottom: 22 }}>
          Invite-only. Enter the email address your invite was sent to and
          we&apos;ll email you a sign-in link.
        </p>

        {sent ? (
          <p className="success-text">
            Check your email — if that address is registered, a sign-in link is
            on its way.
          </p>
        ) : (
          <form onSubmit={sendLink} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <input
              className="input"
              type="email"
              required
              autoFocus
              placeholder="you@school.example"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              suppressHydrationWarning
            />
            <button
              type="submit"
              className="btn btn-primary"
              disabled={busy || !email}
              suppressHydrationWarning
            >
              {busy ? 'Sending…' : 'Send magic link'}
            </button>
          </form>
        )}

        {error && <p className="error-text" style={{ marginTop: 12 }}>{error}</p>}
      </div>
    </main>
  )
}
