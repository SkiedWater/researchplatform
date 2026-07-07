import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import {
  addProjectMember,
  addResourceLink,
  deleteResourceLink,
  removeProjectMember,
  updateProjectMemberRole,
} from '../actions'
import Discussion from './Discussion'
import FilesPanel from './FilesPanel'
import FlagButton from '@/components/FlagButton'

type MemberRow = {
  user_id: string
  role: string
  profiles: { display_name: string } | null
}

type TeamMemberRow = {
  user_id: string
  profiles: { display_name: string } | null
}

const statusPill: Record<string, string> = {
  active: 'pill pill-green',
  done: 'pill pill-blue',
  archived: 'pill pill-gray',
}

const ROLE_OPTIONS = ['lead', 'editor', 'commenter', 'viewer']

export default async function ProjectPage({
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

  // RLS: non-members get nothing back — the project simply doesn't exist for them.
  const { data: project } = await supabase
    .from('projects')
    .select('id, team_id, title, description, overview, status, created_at')
    .eq('id', id)
    .maybeSingle()
  if (!project) notFound()

  const [{ data: members }, { data: myProfile }, { data: team }] = await Promise.all([
    supabase
      .from('project_members')
      // project_members has TWO FKs to profiles (user_id, added_by) — the
      // embed must name which one, or PostgREST rejects it as ambiguous.
      .select('user_id, role, profiles!project_members_user_id_fkey(display_name)')
      .eq('project_id', id)
      .order('added_at', { ascending: true })
      .overrideTypes<MemberRow[]>(),
    supabase.from('profiles').select('role').eq('id', user.id).single(),
    supabase.from('teams').select('id, name').eq('id', project.team_id).maybeSingle(),
  ])

  const myRole = (members ?? []).find((m) => m.user_id === user.id)?.role
  const isAdmin = myProfile?.role === 'admin'
  const isLead = myRole === 'lead' || isAdmin
  const canEdit = myRole === 'lead' || myRole === 'editor' || isAdmin
  const canComment = canEdit || myRole === 'commenter'

  // Content for the three collaboration panels.
  const [{ data: comments }, { data: files }, { data: links }] = await Promise.all([
    supabase
      .from('project_comments')
      .select('id, body, author_id, created_at')
      .eq('project_id', id)
      .order('created_at', { ascending: true })
      .limit(200),
    supabase
      .from('project_files')
      .select('id, file_name, size_bytes, storage_path, uploaded_by, created_at')
      .eq('project_id', id)
      .order('created_at', { ascending: false }),
    supabase
      .from('resource_links')
      .select('id, url, title, added_by, created_at')
      .eq('project_id', id)
      .order('created_at', { ascending: false }),
  ])

  // One display-name map for every author/uploader/adder on the page —
  // includes people later removed from the project (names stay attributed).
  const nameIds = new Set<string>()
  for (const m of members ?? []) nameIds.add(m.user_id)
  for (const c of comments ?? []) if (c.author_id) nameIds.add(c.author_id)
  for (const f of files ?? []) if (f.uploaded_by) nameIds.add(f.uploaded_by)
  for (const l of links ?? []) if (l.added_by) nameIds.add(l.added_by)
  const { data: nameRows } = await supabase
    .from('profiles')
    .select('id, display_name')
    .in('id', [...nameIds])
  const names: Record<string, string> = {}
  for (const r of nameRows ?? []) names[r.id] = r.display_name

  // Picker: team members not already on the project. Team roster visibility is
  // fine — the viewer is on this team (or is admin). No cross-team discovery.
  let candidates: TeamMemberRow[] = []
  if (isLead) {
    const { data: teamRoster } = await supabase
      .from('team_members')
      .select('user_id, profiles(display_name)')
      .eq('team_id', project.team_id)
      .overrideTypes<TeamMemberRow[]>()
    const memberIds = new Set((members ?? []).map((m) => m.user_id))
    candidates = (teamRoster ?? []).filter((t) => !memberIds.has(t.user_id))
  }

  return (
    <div>
      <p style={{ marginBottom: 16 }}>
        <Link href={`/teams/${project.team_id}`} style={{ color: 'var(--accent)', fontSize: 13 }}>
          ← {team?.name ?? 'Team'}
        </Link>
      </p>

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
        <h1 className="page-title">{project.title}</h1>
        <span className={statusPill[project.status] ?? 'pill pill-gray'}>{project.status}</span>
        <span style={{ marginLeft: 'auto' }}>
          <FlagButton targetType="project" targetId={project.id} userId={user.id} label />
        </span>
      </div>
      {project.description && <p className="muted" style={{ marginBottom: 8 }}>{project.description}</p>}
      <p className="faint" style={{ fontSize: 12.5, marginBottom: 24 }}>
        {(members ?? []).map((m) => m.profiles?.display_name ?? '?').join(' · ')}
        {myRole && <> — your role: <span className="pill pill-accent">{myRole}</span></>}
      </p>

      {ok && <p className="success-text" style={{ marginBottom: 12 }}>{ok}</p>}
      {error && <p className="error-text" style={{ marginBottom: 12 }}>{error}</p>}

      <Discussion
        projectId={project.id}
        userId={user.id}
        canComment={canComment}
        isAdmin={isAdmin}
        initialComments={comments ?? []}
        initialNames={names}
      />

      <FilesPanel
        projectId={project.id}
        userId={user.id}
        canEdit={canEdit}
        isLead={isLead}
        files={files ?? []}
        names={names}
      />

      <section style={{ marginBottom: 32 }}>
        <p className="section-label">Resource links</p>
        <div className="card">
          {(links ?? []).length === 0 && (
            <p className="faint" style={{ fontSize: 13, marginBottom: canEdit ? 12 : 0 }}>
              No links yet.
            </p>
          )}
          {(links ?? []).map((l) => (
            <div
              key={l.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '8px 0',
                borderBottom: '1px solid var(--border)',
              }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <a
                  href={l.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: 'var(--accent)', fontSize: 13.5 }}
                >
                  {l.title || l.url}
                </a>
                <p className="faint" style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {l.url}
                  {l.added_by && <> · {names[l.added_by] ?? '…'}</>}
                </p>
              </div>
              {(l.added_by === user.id || isLead) && (
                <form action={deleteResourceLink.bind(null, project.id, l.id)}>
                  <button type="submit" className="btn btn-sm btn-danger">Delete</button>
                </form>
              )}
            </div>
          ))}

          {canEdit && (
            <form
              action={addResourceLink.bind(null, project.id)}
              style={{ display: 'flex', gap: 8, marginTop: 12 }}
            >
              <input className="input" type="url" name="url" required placeholder="https://…" style={{ flex: 2 }} />
              <input className="input" type="text" name="title" maxLength={120} placeholder="Title (optional)" style={{ flex: 1 }} />
              <button type="submit" className="btn">Add link</button>
            </form>
          )}
        </div>
      </section>

      <section style={{ marginBottom: 32 }}>
        <p className="section-label">Timeline</p>
        <Link href={`/projects/${project.id}/timeline`} className="card card-hover" style={{ display: 'block' }}>
          <p style={{ fontSize: 13.5, color: 'var(--accent)' }}>
            View milestones, tasks, and recent activity →
          </p>
        </Link>
      </section>

      <section>
        <p className="section-label">Members</p>
        <table className="table">
          <thead>
            <tr>
              <th>Member</th>
              <th>Role</th>
              {isLead && <th style={{ width: 200 }}>Manage</th>}
            </tr>
          </thead>
          <tbody>
            {(members ?? []).map((m) => (
              <tr key={m.user_id}>
                <td>
                  {m.profiles?.display_name ?? 'Unknown'}
                  {m.user_id === user.id && <span className="faint"> (you)</span>}
                </td>
                <td>
                  <span className={m.role === 'lead' ? 'pill pill-accent' : 'pill pill-gray'}>
                    {m.role}
                  </span>
                </td>
                {isLead && (
                  <td>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <form
                        action={updateProjectMemberRole.bind(null, project.id, m.user_id)}
                        style={{ display: 'flex', gap: 6 }}
                      >
                        <select className="select" name="role" defaultValue={m.role} style={{ width: 110, padding: '4px 8px', fontSize: 12.5 }}>
                          {ROLE_OPTIONS.map((r) => (
                            <option key={r} value={r}>{r}</option>
                          ))}
                        </select>
                        <button type="submit" className="btn btn-sm">Set</button>
                      </form>
                      {m.user_id !== user.id && (
                        <form action={removeProjectMember.bind(null, project.id, m.user_id)}>
                          <button type="submit" className="btn btn-sm btn-danger">Remove</button>
                        </form>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>

        {isLead && (
          <div style={{ marginTop: 16 }}>
            {candidates.length > 0 ? (
              <form
                action={addProjectMember.bind(null, project.id)}
                style={{ display: 'flex', gap: 8, alignItems: 'center' }}
              >
                <select className="select" name="user_id" required style={{ flex: 1 }}>
                  <option value="">Add a team member…</option>
                  {candidates.map((c) => (
                    <option key={c.user_id} value={c.user_id}>
                      {c.profiles?.display_name ?? c.user_id}
                    </option>
                  ))}
                </select>
                <select className="select" name="role" defaultValue="editor" style={{ width: 130 }}>
                  {ROLE_OPTIONS.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
                <button type="submit" className="btn">Add</button>
              </form>
            ) : (
              <p className="faint" style={{ fontSize: 12.5 }}>
                Everyone on the team is already on this project. The picker only
                offers team members — that&apos;s the rule, not a limitation.
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  )
}
