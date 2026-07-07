import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { markAllRead, markRead } from './actions'

type Notification = {
  id: string
  type: string
  project_id: string | null
  body: string
  read: boolean
  created_at: string
}

const typePill: Record<string, string> = {
  mention: 'pill pill-blue',
  assignment: 'pill pill-amber',
}

export default async function NotificationsPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // RLS "read own notifications" already scopes this to the caller.
  const { data: notifications } = await supabase
    .from('notifications')
    .select('id, type, project_id, body, read, created_at')
    .order('created_at', { ascending: false })
    .limit(100)
    .overrideTypes<Notification[]>()

  const unread = (notifications ?? []).filter((n) => !n.read).length

  return (
    <div style={{ maxWidth: 640 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 6 }}>
        <h1 className="page-title">Notifications</h1>
        {unread > 0 && (
          <form action={markAllRead}>
            <button type="submit" className="btn btn-sm">Mark all read</button>
          </form>
        )}
      </div>
      <p className="muted" style={{ marginBottom: 24 }}>
        Mentions and task assignments across your projects.
      </p>

      <div className="card" style={{ padding: 0 }}>
        {(notifications ?? []).length === 0 && (
          <p className="faint" style={{ fontSize: 13, padding: '16px 18px' }}>Nothing yet.</p>
        )}
        {(notifications ?? []).map((n, i) => (
          <div
            key={n.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '12px 18px',
              borderBottom: i < (notifications ?? []).length - 1 ? '1px solid var(--border)' : 'none',
              background: n.read ? 'transparent' : 'var(--accent-soft)',
            }}
          >
            <span className={typePill[n.type] ?? 'pill pill-gray'}>{n.type}</span>
            <span style={{ flex: 1, fontSize: 13.5 }}>
              {n.project_id ? (
                <Link href={`/projects/${n.project_id}`} style={{ color: 'inherit' }}>
                  {n.body}
                </Link>
              ) : (
                n.body
              )}
              <span className="faint" style={{ fontSize: 11.5, display: 'block' }}>
                {new Date(n.created_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
              </span>
            </span>
            {!n.read && (
              <form action={markRead.bind(null, n.id)}>
                <button type="submit" className="btn btn-sm">Mark read</button>
              </form>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
