import { redirect } from 'next/navigation'
import { LogOut, Plus } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { createTeam } from './teams/actions'
import SidebarNav from './SidebarNav'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const [{ data: profile }, { data: teams }, { count: unread }] = await Promise.all([
    supabase.from('profiles').select('display_name, role').eq('id', user.id).single(),
    // RLS limits this to teams the viewer belongs to (admin sees all).
    supabase.from('teams').select('id, name').order('created_at', { ascending: true }),
    supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('read', false),
  ])

  const initials = (profile?.display_name ?? '?').slice(0, 2).toUpperCase()

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">R</span>
          <span className="brand-name">Research Platform</span>
        </div>

        <div style={{ flex: 1 }}>
          <SidebarNav
            teams={teams ?? []}
            isAdmin={profile?.role === 'admin'}
            unread={unread ?? 0}
          />

          <form
            action={createTeam}
            style={{ display: 'flex', gap: 6, marginTop: 12, padding: '0 2px' }}
          >
            <input
              className="input"
              type="text"
              name="name"
              required
              maxLength={80}
              placeholder="New team"
              style={{ fontSize: 12.5, padding: '5px 9px' }}
            />
            <button type="submit" className="btn btn-sm" aria-label="Create team">
              <Plus size={14} />
            </button>
          </form>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="user-chip">
            <span className="avatar">{initials}</span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: 12.5, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {profile?.display_name}
              </span>
              <span className="faint" style={{ fontSize: 11 }}>{profile?.role}</span>
            </span>
            <form action="/auth/signout" method="post" style={{ display: 'flex' }}>
              <button
                type="submit"
                aria-label="Sign out"
                title="Sign out"
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: 'var(--text-muted)',
                  display: 'flex',
                  padding: 4,
                }}
              >
                <LogOut size={15} />
              </button>
            </form>
          </div>
        </div>
      </aside>

      <main className="main-pane">
        <div className="main-inner">{children}</div>
      </main>
    </div>
  )
}
