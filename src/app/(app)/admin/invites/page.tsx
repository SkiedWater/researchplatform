import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { sendInvite } from './actions'

const statusPill: Record<string, string> = {
  pending: 'pill pill-amber',
  accepted: 'pill pill-green',
  revoked: 'pill pill-gray',
}

export default async function InvitesPage({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string; error?: string }>
}) {
  const { sent, error } = await searchParams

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
  // Page-level gate for UX only — RLS on invites is the real guard.
  if (!profile || profile.role !== 'admin' || profile.disabled) redirect('/')

  const { data: invites } = await supabase
    .from('invites')
    .select('email, status, created_at, accepted_at')
    .order('created_at', { ascending: false })

  return (
    <div style={{ maxWidth: 640 }}>
      <h1 className="page-title" style={{ marginBottom: 4 }}>Invites</h1>
      <p className="muted" style={{ marginBottom: 24 }}>
        Invite a student by email. They&apos;ll receive a link to join — this is
        the only way accounts are created.
      </p>

      <form action={sendInvite} style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        <input
          className="input"
          type="email"
          name="email"
          required
          placeholder="student@school.example"
          style={{ flex: 1 }}
        />
        <button type="submit" className="btn btn-primary">Send invite</button>
      </form>

      {sent && <p className="success-text" style={{ marginBottom: 16 }}>Invite sent to {sent}.</p>}
      {error && <p className="error-text" style={{ marginBottom: 16 }}>{error}</p>}

      <table className="table">
        <thead>
          <tr>
            <th>Email</th>
            <th>Status</th>
            <th>Sent</th>
          </tr>
        </thead>
        <tbody>
          {(invites ?? []).map((inv) => (
            <tr key={inv.email + inv.created_at}>
              <td>{inv.email}</td>
              <td>
                <span className={statusPill[inv.status] ?? 'pill pill-gray'}>{inv.status}</span>
              </td>
              <td className="muted">{new Date(inv.created_at).toLocaleDateString()}</td>
            </tr>
          ))}
          {(invites ?? []).length === 0 && (
            <tr>
              <td colSpan={3} className="faint">No invites yet.</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}
