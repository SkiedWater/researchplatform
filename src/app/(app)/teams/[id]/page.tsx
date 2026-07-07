import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { addTeamMember } from '../actions'
import { createProject } from '../../projects/actions'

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

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 4 }}>
        <h1 className="page-title">{team.name}</h1>
        <span className="faint" style={{ fontSize: 13 }}>
          {(roster ?? []).length} member{(roster ?? []).length === 1 ? '' : 's'}
        </span>
      </div>
      <p className="muted" style={{ marginBottom: 24 }}>
        Projects you belong to are shown below — team membership alone doesn&apos;t
        grant project access.
      </p>

      {ok && <p className="success-text" style={{ marginBottom: 12 }}>{ok}</p>}
      {error && <p className="error-text" style={{ marginBottom: 12 }}>{error}</p>}

      <section style={{ marginBottom: 36 }}>
        <p className="section-label">Projects</p>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
            gap: 12,
            marginBottom: 14,
          }}
        >
          {(projects ?? []).map((p) => (
            <Link key={p.id} href={`/projects/${p.id}`} className="card card-hover">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <span style={{ fontWeight: 500, fontSize: 14.5 }}>{p.title}</span>
                <span className={statusPill[p.status] ?? 'pill pill-gray'}>{p.status}</span>
              </div>
              {p.description && (
                <p className="muted" style={{ fontSize: 12.5, marginBottom: 10 }}>
                  {p.description.length > 90 ? p.description.slice(0, 90) + '…' : p.description}
                </p>
              )}
              <p className="faint" style={{ fontSize: 12.5 }}>
                {p.project_comments?.[0]?.count ?? 0} comments · {p.project_files?.[0]?.count ?? 0} files ·{' '}
                {p.project_members?.[0]?.count ?? 0} members
              </p>
            </Link>
          ))}
          {(projects ?? []).length === 0 && (
            <p className="faint" style={{ fontSize: 13 }}>
              No projects you can see in this team yet.
            </p>
          )}
        </div>

        <form
          action={createProject.bind(null, team.id)}
          className="card"
          style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
        >
          <p style={{ fontSize: 13.5, fontWeight: 500 }}>New project</p>
          <input className="input" type="text" name="title" required maxLength={120} placeholder="Project title" />
          <input className="input" type="text" name="description" maxLength={300} placeholder="One-line description (optional)" />
          <div>
            <button type="submit" className="btn btn-primary">Create project</button>
          </div>
          <p className="faint" style={{ fontSize: 12 }}>
            You&apos;ll be the project lead and can add members from this team.
          </p>
        </form>
      </section>

      <section>
        <p className="section-label">Team roster</p>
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
                <td>
                  {m.profiles?.display_name ?? 'Unknown'}
                  {m.user_id === user.id && <span className="faint"> (you)</span>}
                </td>
                <td>
                  <span className={m.role === 'owner' ? 'pill pill-accent' : 'pill pill-gray'}>
                    {m.role}
                  </span>
                </td>
                <td className="muted">{new Date(m.joined_at).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>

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
              placeholder="Add by exact email — no user search exists"
              style={{ flex: 1 }}
            />
            <button type="submit" className="btn">Add to team</button>
          </form>
        )}
      </section>
    </div>
  )
}
