import { redirect } from 'next/navigation'
import { Send } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { sendInvite } from './actions'
import AdminTabs from '../AdminTabs'

const statusPill: Record<string, string> = {
  pending: 'pill pill-amber',
  accepted: 'pill pill-green',
  revoked: 'pill pill-gray',
}

const statusLabel: Record<string, string> = {
  pending: 'Pending',
  accepted: 'Accepted',
  revoked: 'Revoked',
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

  const total = (invites ?? []).length
  const pending = (invites ?? []).filter((i) => i.status === 'pending').length
  const accepted = (invites ?? []).filter((i) => i.status === 'accepted').length

  return (
    <div className="main-narrow">
      <div className="page-head" style={{ marginBottom: 16 }}>
        <h1 className="page-title">Admin Console</h1>
        <p className="page-desc">
          Accounts are created by invitation only. This is the single entry point to the platform.
        </p>
      </div>

      <AdminTabs />

      <div className="stat-grid">
        <div className="stat-tile">
          <p className="stat-value">{total}</p>
          <p className="stat-label">Invites sent</p>
        </div>
        <div className="stat-tile">
          <p className="stat-value">{accepted}</p>
          <p className="stat-label">Accepted</p>
        </div>
        <div className="stat-tile">
          <p className="stat-value" style={{ color: pending > 0 ? 'var(--accent-text)' : undefined }}>
            {pending}
          </p>
          <p className="stat-label">Awaiting reply</p>
        </div>
      </div>

      <div className="panel" style={{ marginBottom: 20 }}>
        <div className="panel-head">
          <span className="panel-title">
            <Send size={14} /> Invite a Student
          </span>
        </div>
        <form action={sendInvite} className="panel-body" style={{ display: 'flex', gap: 8 }}>
          <input
            className="input"
            type="email"
            name="email"
            required
            placeholder="student@school.example"
            style={{ flex: 1 }}
          />
          <button type="submit" className="btn btn-primary">Send Invite</button>
        </form>
      </div>

      {sent && <p className="alert alert-success">Invite sent to {sent}.</p>}
      {error && <p className="alert alert-error">{error}</p>}

      <div className="table-frame">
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
                <td style={{ fontWeight: 500 }}>{inv.email}</td>
                <td>
                  <span className={statusPill[inv.status] ?? 'pill pill-gray'}>
                    {statusLabel[inv.status] ?? inv.status}
                  </span>
                </td>
                <td className="muted">{new Date(inv.created_at).toLocaleDateString()}</td>
              </tr>
            ))}
            {(invites ?? []).length === 0 && (
              <tr>
                <td colSpan={3} className="faint" style={{ textAlign: 'center', padding: '24px 14px' }}>
                  No invitations have been sent yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
