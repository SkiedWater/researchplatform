'use client'

import { Suspense, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { MailCheck } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

function LoginForm() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  // /auth/callback redirects here with ?error=auth when a link can't be used;
  // the proxy redirects with ?disabled=1 when a disabled account is blocked.
  const search = useSearchParams()
  const urlError =
    search.get('error') === 'auth'
      ? 'That sign-in link could not be used. Links are single-use and must be ' +
        'opened in the same browser you requested them from. Request a new one below.'
      : search.get('disabled') === '1'
        ? 'This account has been disabled. Contact your administrator.'
        : null
  const error = formError ?? (busy || sent ? null : urlError)

  async function sendLink(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setFormError(null)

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
      setFormError('Could not send a link to that address. This platform is invite-only.')
    } else {
      setSent(true)
    }
  }

  return (
    <main className="login-scene">
      <div className="login-card">
        <span
          className="brand-mark"
          style={{ width: 40, height: 40, borderRadius: 11, fontSize: 20, marginBottom: 20 }}
        >
          R
        </span>
        <h1 className="page-title" style={{ fontSize: 23, marginBottom: 6 }}>
          Research Platform
        </h1>
        <p className="muted" style={{ marginBottom: 26, fontSize: 13.5 }}>
          Invite-only workspace for student research. Enter the email your invite
          was sent to and we&apos;ll email you a sign-in link.
        </p>

        {sent ? (
          <div className="alert alert-success" style={{ marginBottom: 0 }}>
            <MailCheck size={16} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>
              Check your email — if that address is registered, a sign-in link is
              on its way.
            </span>
          </div>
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
              style={{ padding: '9px 14px' }}
            >
              {busy ? 'Sending…' : 'Send Magic Link'}
            </button>
          </form>
        )}

        {error && <p className="alert alert-error" style={{ marginTop: 14, marginBottom: 0 }}>{error}</p>}

        <p className="faint" style={{ fontSize: 12, marginTop: 24 }}>
          No passwords. Accounts are created by invitation only.
        </p>
      </div>
    </main>
  )
}

// useSearchParams needs a Suspense boundary on statically rendered pages.
export default function LoginPage() {
  return (
    <Suspense fallback={<main className="login-scene" />}>
      <LoginForm />
    </Suspense>
  )
}
