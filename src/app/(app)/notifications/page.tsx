import Link from 'next/link'
import { redirect } from 'next/navigation'
import { BellOff } from 'lucide-react'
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
  announcement: 'pill pill-accent',
}

const typeLabel: Record<string, string> = {
  mention: 'Mention',
  assignment: 'Task',
  announcement: 'Announcement',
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
    <div style={{ maxWidth: 680 }}>
      <div className="page-head">
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
          <h1 className="page-title">Notifications</h1>
          {unread > 0 && (
            <form action={markAllRead}>
              <button type="submit" className="btn btn-sm">Mark All Read</button>
            </form>
          )}
        </div>
        <p className="page-desc">Mentions, task assignments, and announcements across your projects.</p>
      </div>

      <div className="panel">
        {(notifications ?? []).length === 0 && (
          <div className="empty" style={{ padding: '40px 18px' }}>
            <BellOff size={20} style={{ marginBottom: 8, opacity: 0.6 }} />
            <p>You have no notifications yet. Mentions and task assignments will appear here.</p>
          </div>
        )}
        {(notifications ?? []).map((n) => (
          <div
            key={n.id}
            className="panel-row"
            style={{
              background: n.read ? 'transparent' : 'color-mix(in srgb, var(--accent-soft) 45%, transparent)',
            }}
          >
            <span className={typePill[n.type] ?? 'pill pill-gray'}>{typeLabel[n.type] ?? n.type}</span>
            <span style={{ flex: 1, fontSize: 13.5 }}>
              {n.project_id ? (
                <Link href={`/projects/${n.project_id}`} style={{ color: 'inherit', fontWeight: n.read ? 400 : 500 }}>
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
                <button type="submit" className="btn btn-sm">Mark Read</button>
              </form>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
