import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { UserPlus } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { addTeamMember } from '../actions'
import NewProjectForm from './NewProjectForm'

type RosterRow = {
  user_id: string
  role: string
  joined_at: string
  profiles: { display_name: string } | null
}

type ProjectCard = {
  id: string
  title: string
  description: string | null
  status: string
  project_comments: { count: number }[]
  project_files: { count: number }[]
  project_members: { count: number }[]
}

const statusPill: Record<string, string> = {
  active: 'pill pill-green',
  done: 'pill pill-blue',
  archived: 'pill pill-gray',
}

const statusLabel: Record<string, string> = {
  active: 'Active',
  done: 'Complete',
  archived: 'Archived',
}

export default async function TeamPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ ok?: string; error?: string }>
}) {
  const { id } = await params
  const { ok, error } = await searchParams

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: team } = await supabase
    .from('teams')
    .select('id, name')
    .eq('id', id)
    .maybeSingle()
  if (!team) notFound()

  const [{ data: roster }, { data: projects }, { data: myProfile }] = await Promise.all([
    supabase
      .from('team_members')
      .select('user_id, role, joined_at, profiles(display_name)')
      .eq('team_id', id)
      .order('joined_at', { ascending: true })
      .overrideTypes<RosterRow[]>(),
    // RLS: only projects the viewer is a member of come back (admin sees all).
    supabase
      .from('projects')
      .select(
        'id, title, description, status, project_comments(count), project_files(count), project_members(count)'
      )
      .eq('team_id', id)
      .order('created_at', { ascending: false })
      .overrideTypes<ProjectCard[]>(),
    supabase.from('profiles').select('role').eq('id', user.id).single(),
  ])

  const myTeamRole = (roster ?? []).find((r) => r.user_id === user.id)?.role
  const canManageTeam = myTeamRole === 'owner' || myProfile?.role === 'admin'
  const rosterCount = (roster ?? []).length

  return (
    <div>
      <div className="page-head">
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
          <h1 className="page-title">{team.name}</h1>
          <span className="pill pill-gray">
            {rosterCount} member{rosterCount === 1 ? '' : 's'}
          </span>
        </div>
        <p className="page-desc">
          The projects below are limited to those you are a member of. Team membership alone does not grant access to a project.
        </p>
      </div>

      {ok && <p className="alert alert-success">{ok}</p>}
      {error && <p className="alert alert-error">{error}</p>}

      <section style={{ marginBottom: 40 }}>
        <p className="section-label">Projects</p>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))',
            gap: 14,
            marginBottom: 16,
          }}
        >
          {(projects ?? []).map((p) => (
            <Link key={p.id} href={`/projects/${p.id}`} className="entity-card card-hover">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span className="entity-title">{p.title}</span>
                <span className={statusPill[p.status] ?? 'pill pill-gray'}>
                  {statusLabel[p.status] ?? p.status}
                </span>
              </div>
              {p.description && (
                <p className="muted" style={{ fontSize: 12.5 }}>
                  {p.description.length > 90 ? p.description.slice(0, 90) + '…' : p.description}
                </p>
              )}
              <p className="faint" style={{ fontSize: 12.5, marginTop: 'auto' }}>
                {p.project_comments?.[0]?.count ?? 0} comments · {p.project_files?.[0]?.count ?? 0} files ·{' '}
                {p.project_members?.[0]?.count ?? 0} members
              </p>
            </Link>
          ))}
          {(projects ?? []).length === 0 && (
            <div className="card empty" style={{ gridColumn: '1 / -1' }}>
              No projects you can see in this team yet.
            </div>
          )}
        </div>

        <NewProjectForm teamId={team.id} />
      </section>

      <section>
        <p className="section-label">Team roster</p>
        <div className="table-frame">
          <table className="table">
            <thead>
              <tr>
                <th>Member</th>
                <th>Role</th>
                <th>Joined</th>
              </tr>
            </thead>
            <tbody>
              {(roster ?? []).map((m) => (
                <tr key={m.user_id}>
                  <td style={{ fontWeight: 500 }}>
                    {m.profiles?.display_name ?? 'Unknown'}
                    {m.user_id === user.id && <span className="faint" style={{ fontWeight: 400 }}> (you)</span>}
                  </td>
                  <td>
                    <span className={m.role === 'owner' ? 'pill pill-accent' : 'pill pill-gray'}>
                      {m.role === 'owner' ? 'Owner' : 'Member'}
                    </span>
                  </td>
                  <td className="muted">{new Date(m.joined_at).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {canManageTeam && (
          <form
            action={addTeamMember.bind(null, team.id)}
            style={{ display: 'flex', gap: 8, marginTop: 16 }}
          >
            <input
              className="input"
              type="email"
              name="email"
              required
              placeholder="Enter a member's exact email address"
              style={{ flex: 1 }}
            />
            <button type="submit" className="btn">
              <UserPlus size={14} /> Add to Team
            </button>
          </form>
        )}
      </section>
    </div>
  )
}
