import Link from 'next/link'
import { redirect } from 'next/navigation'
import { LogOut, Plus } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import SidebarNav from './SidebarNav'

const PERSONAL_TEAM_NAME = 'Personal workspace'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const [{ data: profile }, { data: teams }, { data: projects }, { count: unread }] =
    await Promise.all([
      supabase.from('profiles').select('display_name, role').eq('id', user.id).single(),
      // RLS limits this to teams the viewer belongs to (admin sees all).
      supabase.from('teams').select('id, name, created_by').order('created_at', { ascending: true }),
      // RLS limits this to projects the viewer is a member of.
      supabase
        .from('projects')
        .select('id, title, status')
        .order('created_at', { ascending: false })
        .limit(12),
      supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('read', false),
    ])

  // The personal workspace is plumbing, not a place — its projects appear in
  // the Projects list, so the team itself stays out of the sidebar.
  const visibleTeams = (teams ?? []).filter((t) => t.name !== PERSONAL_TEAM_NAME)

  const initials = (profile?.display_name ?? '?').slice(0, 2).toUpperCase()

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">R</span>
          <span className="brand-name">Research Platform</span>
        </div>

        <Link
          href="/create"
          className="btn btn-primary"
          style={{ width: '100%', justifyContent: 'center', gap: 7 }}
        >
          <Plus size={15} /> Create
        </Link>

        <div style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
          <SidebarNav
            teams={visibleTeams}
            projects={projects ?? []}
            isAdmin={profile?.role === 'admin'}
            unread={unread ?? 0}
          />
        </div>

        <div className="user-chip">
          <span className="avatar">{initials}</span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span
              style={{
                display: 'block',
                fontSize: 12.5,
                fontWeight: 500,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {profile?.display_name}
            </span>
            <span className="faint" style={{ fontSize: 11, textTransform: 'capitalize' }}>
              {profile?.role}
            </span>
          </span>
          <form action="/auth/signout" method="post" style={{ display: 'flex' }}>
            <button type="submit" aria-label="Sign out" title="Sign out" className="icon-btn">
              <LogOut size={15} />
            </button>
          </form>
        </div>
      </aside>

      <main className="main-pane">
        <div className="main-inner">{children}</div>
      </main>
    </div>
  )
}
